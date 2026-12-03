from calendar import monthrange
from datetime import date, datetime, timezone
from math import atan2, cos, radians, sin, sqrt
from typing import Optional

from fastapi import HTTPException, Request, status
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from src.attendance.dtos import (
    PunchInRequest,
    PunchOutRequest,
    RegularizationCreateRequest,
    RegularizationReviewRequest,
    TeamAttendanceReport
)
from src.attendance.models import (
    Attendance,
    AttendanceRegularization,
    AttendanceStatus,
    LeaveRequest,
    LeaveRequestStatus,
    LeaveType,
    RegularizationStatus
)
from src.tasks.controller import get_subordinate_ids
from src.user.models import RoleTier, User

# --- GEOFENCING & NETWORK CONFIGURATION ---
COMPANY_LAT = 28.4595
COMPANY_LNG = 77.0266
MAX_RADIUS_METERS = 500.0
OFFICE_SUBNET_PREFIX = "192.168.100."


def _company_user_ids(user: User, db: Session) -> list[int]:
    clean_company = (user.company_name or "").strip().lower()
    rows = db.query(User.id).filter(
        func.lower(func.trim(User.company_name)) == clean_company
    ).all()
    return [r.id for r in rows]


def get_utc_now() -> datetime:
    """Consistent naive UTC datetime for MySQL / TiDB compatibility."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _to_naive_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def calculate_distance(lat1: Optional[float], lon1: Optional[float], lat2: Optional[float], lon2: Optional[float]) -> float:
    """Safe Haversine distance in meters (never crashes on None)."""
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return 0.0
    R = 6371000.0
    dlat = radians(float(lat2) - float(lat1))
    dlon = radians(float(lon2) - float(lon1))
    a = sin(dlat / 2) ** 2 + cos(radians(float(lat1))) * cos(radians(float(lat2))) * sin(dlon / 2) ** 2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))
    return R * c


def close_stale_previous_shifts(user_id: int, db: Session) -> None:
    """Auto-closes any forgotten unclosed shift from previous days so today starts fresh."""
    today = get_utc_now().date()
    stale_records = db.query(Attendance).filter(
        Attendance.user_id == user_id,
        Attendance.date < today,
        Attendance.punch_out.is_(None)
    ).all()

    for rec in stale_records:
        rec.punch_out = datetime.combine(rec.date, datetime.max.time()).replace(microsecond=0)
        rec.total_hours = float(rec.total_hours or 0.0)
        rec.status = AttendanceStatus.HALF_DAY
        rec.notes = f"{rec.notes or ''} | Auto-closed missed checkout".strip(" |")

    if stale_records:
        db.commit()


def punch_in_user(request: Request, data: PunchInRequest, current_user: User, db: Session) -> Attendance:
    try:
        close_stale_previous_shifts(current_user.id, db)
    except Exception:
        db.rollback()

    now = get_utc_now()
    today = now.date()

    existing = db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date == today
    ).first()

    if existing and existing.punch_out is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You are already punched in for today."
        )

    if existing and existing.punch_out is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already checked out for today. Next check-in is available tomorrow."
        )

    has_approved_wfh = db.query(LeaveRequest).filter(
        LeaveRequest.user_id == current_user.id,
        LeaveRequest.leave_type == LeaveType.WFH,
        LeaveRequest.status == LeaveRequestStatus.APPROVED,
        LeaveRequest.start_date <= today,
        LeaveRequest.end_date >= today
    ).first() is not None

    lat = getattr(data, "latitude", None)
    lng = getattr(data, "longitude", None)

    if not has_approved_wfh:
        if lat is None or lng is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Location access is required for office check-in unless you have an approved WFH for today."
            )
        distance = calculate_distance(COMPANY_LAT, COMPANY_LNG, lat, lng)
        if distance > MAX_RADIUS_METERS:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Geofence Error: You are {round(distance)} meters away from the office."
            )

    default_note = "Checked in (Approved WFH)" if has_approved_wfh else "Checked in (Office Geofence)"
    record = Attendance(
        user_id=current_user.id,
        date=today,
        punch_in=now,
        total_hours=0.0,
        notes=getattr(data, "notes", None) or default_note,
        status=AttendanceStatus.PRESENT
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
    
def punch_out_user(data: PunchOutRequest, current_user: User, db: Session) -> Attendance:
    now = get_utc_now()
    today = now.date()

    record = db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date == today,
        Attendance.punch_out.is_(None)
    ).first()

    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active punch-in found for today. Please punch in first."
        )

    record.punch_out = now

    in_time = _to_naive_utc(record.punch_in) or now
    out_time = _to_naive_utc(record.punch_out) or now

    session_seconds = max(0.0, (out_time - in_time).total_seconds())
    session_hours = session_seconds / 3600.0
    cumulative_hours = round(float(record.total_hours or 0.0) + session_hours, 2)

    record.total_hours = cumulative_hours
    record.status = AttendanceStatus.HALF_DAY if cumulative_hours < 4.5 else AttendanceStatus.PRESENT

    if getattr(data, "notes", None):
        record.notes = f"{record.notes or ''} | Out: {data.notes}".strip(" |")

    db.commit()
    db.refresh(record)
    return record


def get_my_today_status(current_user: User, db: Session) -> Optional[Attendance]:
    try:
        close_stale_previous_shifts(current_user.id, db)
    except Exception:
        db.rollback()

    today = get_utc_now().date()
    return db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date == today
    ).first()


def get_team_attendance_summary(query_date: Optional[date], current_user: User, db: Session) -> TeamAttendanceReport:
    if not query_date:
        query_date = get_utc_now().date()

    if current_user.role_tier in [RoleTier.ADMIN, RoleTier.HR]:
        company_ids = _company_user_ids(current_user, db)
        records = db.query(Attendance).filter(
            Attendance.date == query_date,
            Attendance.user_id.in_(company_ids)
        ).all() if company_ids else []
    else:
        subordinate_ids = get_subordinate_ids(current_user) or []
        records = db.query(Attendance).filter(
            Attendance.date == query_date,
            Attendance.user_id.in_(subordinate_ids)
        ).all() if subordinate_ids else []

    return TeamAttendanceReport(
        date=query_date,
        total_checked_in=len(records),
        records=records
    )


# --- REGULARIZATION MODULE ---
def submit_regularization_request(
    data: RegularizationCreateRequest,
    current_user: User,
    db: Session
) -> AttendanceRegularization:
    today = get_utc_now().date()
    if data.target_date > today:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot regularize attendance for a future date."
        )

    punch_in_naive = _to_naive_utc(data.requested_punch_in)
    punch_out_naive = _to_naive_utc(data.requested_punch_out)

    if punch_out_naive and punch_in_naive and punch_out_naive <= punch_in_naive:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Check-out time must be after check-in time."
        )

    existing_pending = db.query(AttendanceRegularization).filter(
        AttendanceRegularization.user_id == current_user.id,
        AttendanceRegularization.target_date == data.target_date,
        AttendanceRegularization.status == RegularizationStatus.PENDING
    ).first()
    if existing_pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A regularization request for this date is already pending."
        )

    req = AttendanceRegularization(
        user_id=current_user.id,
        target_date=data.target_date,
        requested_punch_in=punch_in_naive,
        requested_punch_out=punch_out_naive,
        reason=data.reason
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


def list_regularization_requests(current_user: User, db: Session):
    if current_user.role_tier in [RoleTier.ADMIN, RoleTier.HR]:
        company_ids = _company_user_ids(current_user, db)
        if not company_ids:
            return []
        return db.query(AttendanceRegularization).filter(
            AttendanceRegularization.user_id.in_(company_ids)
        ).order_by(AttendanceRegularization.created_at.desc()).all()

    if current_user.role_tier == RoleTier.MANAGER:
        sub_ids = (get_subordinate_ids(current_user) or []) + [current_user.id]
        return db.query(AttendanceRegularization).filter(
            AttendanceRegularization.user_id.in_(sub_ids)
        ).order_by(AttendanceRegularization.created_at.desc()).all()

    return db.query(AttendanceRegularization).filter(
        AttendanceRegularization.user_id == current_user.id
    ).order_by(AttendanceRegularization.created_at.desc()).all()


def review_regularization_request(
    request_id: int,
    data: RegularizationReviewRequest,
    current_user: User,
    db: Session
) -> AttendanceRegularization:
    req = db.query(AttendanceRegularization).filter(AttendanceRegularization.id == request_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Regularization request not found.")

    applicant = db.query(User).filter(User.id == req.user_id).first()
    if not applicant or (applicant.company_name or "").strip().lower() != (current_user.company_name or "").strip().lower():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Request belongs to a different workspace.")

    if current_user.role_tier == RoleTier.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin manages workspace operations; Attendance regularizations are approved by the reporting Manager or HR."
        )

    is_direct_manager = (
        current_user.role_tier == RoleTier.MANAGER
        and req.user_id != current_user.id
        and (applicant.manager_id == current_user.id or req.user_id in (get_subordinate_ids(current_user) or []))
    )
    is_hr = current_user.role_tier == RoleTier.HR and req.user_id != current_user.id

    if not (is_direct_manager or is_hr):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the member's reporting Manager or HR can review regularization requests."
        )

    req.status = data.status
    req.reviewed_by_id = current_user.id
    req.admin_notes = data.admin_notes

    if data.status == RegularizationStatus.APPROVED:
        att = db.query(Attendance).filter(
            Attendance.user_id == req.user_id,
            Attendance.date == req.target_date
        ).first()

        if not att:
            att = Attendance(user_id=req.user_id, date=req.target_date)
            db.add(att)

        att.punch_in = _to_naive_utc(req.requested_punch_in)
        att.punch_out = _to_naive_utc(req.requested_punch_out)
        att.notes = f"Regularized: {req.reason}"

        if att.punch_out and att.punch_in:
            secs = (att.punch_out - att.punch_in).total_seconds()
            hours = round(max(0.0, secs / 3600.0), 2)
            att.total_hours = hours
            att.status = AttendanceStatus.HALF_DAY if hours < 4.5 else AttendanceStatus.PRESENT
        else:
            att.total_hours = 0.0
            att.status = AttendanceStatus.PRESENT

    db.commit()
    db.refresh(req)
    return req


def get_my_monthly_attendance(month_str: Optional[str], current_user: User, db: Session):
    """Returns daily check-in/check-out records and live + saved hours for the selected YYYY-MM month."""
    now = get_utc_now()
    if not month_str or len(month_str) != 7:
        month_str = now.strftime("%Y-%m")

    year, month = map(int, month_str.split("-"))
    _, last_day = monthrange(year, month)
    start_dt = date(year, month, 1)
    end_dt = date(year, month, last_day)

    records = db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date >= start_dt,
        Attendance.date <= end_dt
    ).order_by(Attendance.date.desc()).all()

    formatted_records = []
    monthly_total_hours = 0.0

    for r in records:
        logged_hrs = float(r.total_hours or 0.0)
        if r.punch_in and not r.punch_out:
            in_naive = _to_naive_utc(r.punch_in) or now
            active_hrs = max(0.0, (now - in_naive).total_seconds() / 3600.0)
            effective_hrs = round(logged_hrs + active_hrs, 2)
        else:
            effective_hrs = round(logged_hrs, 2)

        monthly_total_hours += effective_hrs
        formatted_records.append({
            "id": r.id,
            "date": r.date.isoformat(),
            "punch_in": r.punch_in.isoformat() if r.punch_in else None,
            "punch_out": r.punch_out.isoformat() if r.punch_out else None,
            "total_hours": effective_hrs,
            "status": r.status.value if hasattr(r.status, "value") else str(r.status),
            "notes": r.notes
        })

    present_days = sum(1 for r in records if r.status in [AttendanceStatus.PRESENT, AttendanceStatus.HALF_DAY])

    return {
        "month": month_str,
        "total_hours": round(monthly_total_hours, 2),
        "present_days": present_days,
        "records": formatted_records
    }


def get_company_live_statuses(current_user: User, db: Session):
    """Returns today's live status for every teammate in the same company."""
    today = get_utc_now().date()

    user_company = (current_user.company_name or "").strip().lower()
    if user_company:
        company_users = db.query(User).filter(
            or_(
                func.lower(func.trim(User.company_name)) == user_company,
                User.company_name.is_(None),
                User.company_name == ""
            )
        ).all()
    else:
        company_users = db.query(User).all()

    user_ids = [u.id for u in company_users]
    if not user_ids:
        return {}

    att_rows = db.query(Attendance).filter(
        Attendance.user_id.in_(user_ids),
        or_(
            Attendance.date == today,
            Attendance.punch_out.is_(None)
        )
    ).order_by(Attendance.id.asc()).all()

    todays_att = {}
    for a in att_rows:
        if a.date == today or a.punch_out is None:
            todays_att[a.user_id] = a

    approved_leaves = db.query(LeaveRequest).filter(
        LeaveRequest.user_id.in_(user_ids),
        LeaveRequest.status == LeaveRequestStatus.APPROVED,
        LeaveRequest.start_date <= today,
        LeaveRequest.end_date >= today
    ).all()
    leave_map = {l.user_id: l for l in approved_leaves}

    status_map = {}
    for u in company_users:
        att = todays_att.get(u.id)
        lv = leave_map.get(u.id)

        if att and att.punch_in and not att.punch_out:
            status_map[str(u.id)] = {
                "state": "CHECKED_IN",
                "label": "Checked in",
                "punch_in": att.punch_in.isoformat(),
                "mode": "WFH" if (lv and lv.leave_type == LeaveType.WFH) else "Office"
            }
        elif att and att.punch_out and att.date == today:
            status_map[str(u.id)] = {
                "state": "CHECKED_OUT",
                "label": f"Checked out ({att.total_hours}h)",
                "punch_in": att.punch_in.isoformat() if att.punch_in else None,
                "mode": "WFH" if (lv and lv.leave_type == LeaveType.WFH) else "Office"
            }
        elif lv:
            if lv.leave_type == LeaveType.WFH:
                status_map[str(u.id)] = {"state": "WFH", "label": "Work From Home", "punch_in": None, "mode": "WFH"}
            else:
                status_map[str(u.id)] = {"state": "ON_LEAVE", "label": f"On Leave ({lv.leave_type.value})", "punch_in": None, "mode": "Leave"}
        else:
            status_map[str(u.id)] = {"state": "NOT_CHECKED_IN", "label": "Not checked in", "punch_in": None, "mode": "Offline"}

    return status_map