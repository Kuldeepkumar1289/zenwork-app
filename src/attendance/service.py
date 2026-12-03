from calendar import monthrange
from datetime import date, datetime, timezone
import ipaddress
import json
import math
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
    OfficeNetworkConfig,
    RegularizationStatus,
    UserFaceProfile
)
from src.tasks.controller import get_subordinate_ids
from src.user.models import RoleTier, User

FACE_MATCH_THRESHOLD = 0.52


def _company_key(user: User) -> str:
    return (user.company_name or "").strip().lower()


def _company_user_ids(user: User, db: Session) -> list[int]:
    clean_company = _company_key(user)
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


def _get_client_ip(request: Request) -> str:
    """Extracts the real client public IP behind Render / reverse proxies."""
    cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
    if cf_ip:
        return cf_ip.replace("::ffff:", "")

    xff = (request.headers.get("x-forwarded-for") or "").strip()
    if xff:
        first_ip = xff.split(",")[0].strip()
        if first_ip:
            return first_ip.replace("::ffff:", "")

    real_ip = (request.headers.get("x-real-ip") or "").strip()
    if real_ip:
        return real_ip.replace("::ffff:", "")

    host = request.client.host if request.client else ""
    return (host or "").strip().replace("::ffff:", "")


def _is_office_ip_allowed(client_ip: str, allowed_ips_raw: str) -> bool:
    """Checks exact IP, prefix (e.g. 203.0.113.), or CIDR (e.g. 203.0.113.0/24)."""
    if not client_ip or not allowed_ips_raw:
        return False

    entries = [
        item.strip()
        for item in allowed_ips_raw.replace("\n", ",").split(",")
        if item.strip()
    ]
    if not entries:
        return False

    for entry in entries:
        if "/" in entry:
            try:
                net = ipaddress.ip_network(entry, strict=False)
                if ipaddress.ip_address(client_ip) in net:
                    return True
            except ValueError:
                continue
        elif entry.endswith("."):
            if client_ip.startswith(entry):
                return True
        else:
            if client_ip == entry:
                return True

    return False


def _euclidean_distance(vec1: list[float], vec2: list[float]) -> float:
    if not vec1 or not vec2 or len(vec1) != 128 or len(vec2) != 128:
        return 999.0
    return math.sqrt(sum((float(a) - float(b)) ** 2 for a, b in zip(vec1, vec2)))


def _has_approved_wfh_today(user_id: int, today: date, db: Session) -> bool:
    return (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.user_id == user_id,
            LeaveRequest.leave_type == LeaveType.WFH,
            LeaveRequest.status == LeaveRequestStatus.APPROVED,
            LeaveRequest.start_date <= today,
            LeaveRequest.end_date >= today,
        )
        .first()
        is not None
    )


def _get_company_network_row(user: User, db: Session) -> Optional[OfficeNetworkConfig]:
    key = _company_key(user)
    if not key:
        return None
    return (
        db.query(OfficeNetworkConfig)
        .filter(func.lower(func.trim(OfficeNetworkConfig.company_name)) == key)
        .first()
    )


def get_attendance_verification_status(request: Request, current_user: User, db: Session) -> dict:
    today = get_utc_now().date()
    client_ip = _get_client_ip(request)
    net_cfg = _get_company_network_row(current_user, db)
    allowed_raw = net_cfg.allowed_ips if net_cfg else ""
    office_configured = bool(allowed_raw and allowed_raw.strip())
    is_office_wifi = _is_office_ip_allowed(client_ip, allowed_raw) if office_configured else False
    has_wfh = _has_approved_wfh_today(current_user.id, today, db)
    face_profile = db.query(UserFaceProfile).filter(UserFaceProfile.user_id == current_user.id).first()

    return {
        "client_ip": client_ip,
        "office_configured": office_configured,
        "is_office_wifi": is_office_wifi,
        "has_approved_wfh": has_wfh,
        "face_enrolled": face_profile is not None,
        "requires_wifi_for_checkin": not has_wfh,
        "requires_face_for_checkin": True,
        "requires_wifi_for_checkout": not has_wfh,
        "requires_face_for_checkout": False,
    }


def enroll_user_face(descriptor: list[float], current_user: User, db: Session) -> dict:
    if len(descriptor) != 128 or any(math.isnan(float(x)) or math.isinf(float(x)) for x in descriptor):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid face scan data. Please keep your face clearly visible in the camera."
        )

    existing = db.query(UserFaceProfile).filter(UserFaceProfile.user_id == current_user.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your face is already registered. Ask an Admin to reset it if you need to re-enroll."
        )

    clean_vec = [round(float(x), 6) for x in descriptor]
    profile = UserFaceProfile(
        user_id=current_user.id,
        descriptor_json=json.dumps(clean_vec),
        enrolled_at=get_utc_now(),
        updated_at=get_utc_now(),
    )
    db.add(profile)
    db.commit()
    return {"message": "Face registered successfully.", "face_enrolled": True}


def admin_reset_user_face(target_user_id: int, current_user: User, db: Session) -> dict:
    if current_user.role_tier != RoleTier.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Super Admin can reset an employee's registered face."
        )

    target = db.query(User).filter(User.id == target_user_id).first()
    if not target or _company_key(target) != _company_key(current_user):
        raise HTTPException(status_code=404, detail="Employee not found in your workspace.")

    profile = db.query(UserFaceProfile).filter(UserFaceProfile.user_id == target.id).first()
    if profile:
        db.delete(profile)
        db.commit()

    return {"message": f"Face profile reset for {target.full_name}. They can enroll again on next check-in."}


def get_office_network_config(request: Request, current_user: User, db: Session) -> dict:
    if current_user.role_tier != RoleTier.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")

    client_ip = _get_client_ip(request)
    cfg = _get_company_network_row(current_user, db)
    return {
        "company_name": current_user.company_name,
        "current_ip": client_ip,
        "allowed_ips": cfg.allowed_ips if cfg else "",
        "updated_at": cfg.updated_at.isoformat() if (cfg and cfg.updated_at) else None,
    }


def update_office_network_config(allowed_ips: str, current_user: User, db: Session) -> dict:
    if current_user.role_tier != RoleTier.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required.")

    entries = [
        item.strip()
        for item in (allowed_ips or "").replace("\n", ",").split(",")
        if item.strip()
    ]
    if not entries:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please enter at least one valid Office Wi-Fi IP address."
        )

    for entry in entries:
        if "/" in entry:
            try:
                ipaddress.ip_network(entry, strict=False)
            except ValueError:
                raise HTTPException(status_code=400, detail=f"Invalid CIDR network: {entry}")
        elif entry.endswith("."):
            parts = entry.rstrip(".").split(".")
            if len(parts) not in (1, 2, 3) or not all(p.isdigit() and 0 <= int(p) <= 255 for p in parts):
                raise HTTPException(status_code=400, detail=f"Invalid IP prefix: {entry}")
        else:
            try:
                ipaddress.ip_address(entry)
            except ValueError:
                raise HTTPException(status_code=400, detail=f"Invalid IP address: {entry}")

    normalized = ", ".join(dict.fromkeys(entries))
    cfg = _get_company_network_row(current_user, db)
    if not cfg:
        cfg = OfficeNetworkConfig(
            company_name=(current_user.company_name or "").strip(),
            allowed_ips=normalized,
            updated_by_id=current_user.id,
            updated_at=get_utc_now(),
        )
        db.add(cfg)
    else:
        cfg.allowed_ips = normalized
        cfg.updated_by_id = current_user.id
        cfg.updated_at = get_utc_now()

    db.commit()
    db.refresh(cfg)
    return {
        "message": "Office Wi-Fi IP settings saved.",
        "allowed_ips": cfg.allowed_ips,
    }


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

    has_approved_wfh = _has_approved_wfh_today(current_user.id, today, db)
    client_ip = _get_client_ip(request)

    # 1. Office Wi-Fi IP check (required when NOT on approved WFH)
    if not has_approved_wfh:
        net_cfg = _get_company_network_row(current_user, db)
        if not net_cfg or not (net_cfg.allowed_ips or "").strip():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Office Wi-Fi IP is not configured yet. Ask your Admin to save the Office Wi-Fi IP in Admin Control."
            )
        if not _is_office_ip_allowed(client_ip, net_cfg.allowed_ips):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Connect to Office Wi-Fi to check in. Your current IP ({client_ip}) does not match the office network."
            )

    # 2. Live Camera Face Match (required for BOTH In-Office and WFH check-in)
    face_profile = db.query(UserFaceProfile).filter(UserFaceProfile.user_id == current_user.id).first()
    if not face_profile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="FACE_NOT_ENROLLED: Please register your face in the camera before checking in."
        )

    live_desc = getattr(data, "face_descriptor", None)
    if not live_desc or len(live_desc) != 128:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Live camera face verification is required to check in."
        )

    stored_desc = json.loads(face_profile.descriptor_json)
    distance = _euclidean_distance(stored_desc, live_desc)
    if distance > FACE_MATCH_THRESHOLD:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Face did not match your registered profile. Ensure good lighting and look directly at the camera."
        )

    default_note = (
        "Checked in (Approved WFH • Face Verified)"
        if has_approved_wfh
        else f"Checked in (Office Wi-Fi {client_ip} • Face Verified)"
    )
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


def punch_out_user(request: Request, data: PunchOutRequest, current_user: User, db: Session) -> Attendance:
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

    has_approved_wfh = _has_approved_wfh_today(current_user.id, today, db)

    # In-office check-out requires Office Wi-Fi IP match (no face match needed)
    if not has_approved_wfh:
        client_ip = _get_client_ip(request)
        net_cfg = _get_company_network_row(current_user, db)
        if not net_cfg or not (net_cfg.allowed_ips or "").strip():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Office Wi-Fi IP is not configured yet. Ask your Admin to save the Office Wi-Fi IP."
            )
        if not _is_office_ip_allowed(client_ip, net_cfg.allowed_ips):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Connect to Office Wi-Fi to check out. Your current IP ({client_ip}) does not match the office network."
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
    if not applicant or _company_key(applicant) != _company_key(current_user):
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

    user_company = _company_key(current_user)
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