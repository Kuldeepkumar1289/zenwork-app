from sqlalchemy import func
from datetime import date
from typing import List, Optional
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session

from src.attendance.dtos import (
    ApplyLeaveRequest,
    AttendanceResponse,
    FaceEnrollRequest,
    LeaveRequestResponse,
    OfficeNetworkUpdateRequest,
    PunchInRequest,
    PunchOutRequest,
    RegularizationCreateRequest,
    RegularizationResponse,
    RegularizationReviewRequest,
    ReviewLeaveRequest,
    TeamAttendanceReport
)
from src.attendance.leave_controller import (
    get_user_quotas,
    list_leave_requests,
    review_leave_or_wfh,
    submit_leave_or_wfh
)
from src.attendance.service import (
    admin_reset_user_face,
    enroll_user_face,
    get_attendance_verification_status,
    get_company_live_statuses,
    get_my_monthly_attendance,
    get_my_today_status,
    get_office_network_config,
    get_team_attendance_summary,
    list_regularization_requests,
    punch_in_user,
    punch_out_user,
    review_regularization_request,
    submit_regularization_request,
    update_office_network_config
)
from src.user.models import User
from src.utils.db import get_db
from src.utils.dependencies import get_current_user

attendance_router = APIRouter(prefix="/attendance", tags=["Attendance & Work Sessions"])


# --- Wi-Fi IP & Face Verification Endpoints ---

@attendance_router.get("/verification-status", summary="Get Office Wi-Fi IP, WFH mode, and Face registration status")
def fetch_verification_status(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_attendance_verification_status(request=request, current_user=current_user, db=db)


@attendance_router.post("/face/enroll", summary="Register employee face descriptor from live camera")
def register_face(
    data: FaceEnrollRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return enroll_user_face(descriptor=data.descriptor, current_user=current_user, db=db)


@attendance_router.delete("/face/{user_id}", summary="Admin: Reset an employee's registered face")
def reset_employee_face(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return admin_reset_user_face(target_user_id=user_id, current_user=current_user, db=db)


@attendance_router.get("/office-network", summary="Admin: Get current IP and configured Office Wi-Fi IPs")
def fetch_office_network(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_office_network_config(request=request, current_user=current_user, db=db)


@attendance_router.put("/office-network", summary="Admin: Save allowed Office Wi-Fi IP(s)")
def save_office_network(
    data: OfficeNetworkUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return update_office_network_config(allowed_ips=data.allowed_ips, current_user=current_user, db=db)


# --- Daily Punch In / Out Endpoints ---

@attendance_router.get("/quotas", summary="Get employee Leave & WFH balances")
def fetch_my_quotas(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_user_quotas(current_user, db)


@attendance_router.post("/punch-in", response_model=AttendanceResponse, status_code=status.HTTP_201_CREATED)
def punch_in(
    request: Request,
    data: PunchInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Punch in to start today's work shift (Office Wi-Fi + Face for office; Face for WFH)."""
    return punch_in_user(request=request, data=data, current_user=current_user, db=db)


@attendance_router.post("/punch-out", response_model=AttendanceResponse)
def punch_out(
    request: Request,
    data: PunchOutRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Punch out to end shift (Office Wi-Fi required for office; anywhere for WFH; no face scan needed)."""
    return punch_out_user(request=request, data=data, current_user=current_user, db=db)


@attendance_router.get("/me/today", response_model=Optional[AttendanceResponse])
def get_today_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Check current punch status for today."""
    return get_my_today_status(current_user=current_user, db=db)


@attendance_router.get("/me/history", summary="Get daily check-in/check-out records for a given month (YYYY-MM)")
def fetch_my_monthly_history(
    month: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_my_monthly_attendance(month_str=month, current_user=current_user, db=db)


@attendance_router.get("/team", response_model=TeamAttendanceReport)
def get_team_attendance(
    target_date: Optional[date] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Manager view: Subordinates' attendance and punch records."""
    return get_team_attendance_summary(query_date=target_date, current_user=current_user, db=db)


@attendance_router.get("/team/live-status", summary="Get today's live Check-in, WFH, and Leave status for all company members")
def fetch_company_live_statuses(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_company_live_statuses(current_user=current_user, db=db)


# --- Leaves & Work From Home (WFH) Endpoints ---

@attendance_router.post("/leaves", response_model=LeaveRequestResponse, status_code=status.HTTP_201_CREATED)
def apply_leave(
    data: ApplyLeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Apply for Casual Leave, Sick Leave, Earned Leave, or Work From Home (WFH)."""
    return submit_leave_or_wfh(data=data, current_user=current_user, db=db)


@attendance_router.patch("/leaves/{request_id}/review", response_model=LeaveRequestResponse)
def review_leave(
    request_id: int,
    data: ReviewLeaveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Approve or Reject a Leave/WFH request (Reporting Manager or HR)."""
    return review_leave_or_wfh(request_id=request_id, data=data, current_user=current_user, db=db)


@attendance_router.get("/leaves", response_model=List[LeaveRequestResponse])
def get_leaves(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """View leave & WFH requests (Self for Members, Team for Managers, All for Admins)."""
    return list_leave_requests(current_user=current_user, db=db)


# --- Regularization Endpoints ---

@attendance_router.post("/regularize", response_model=RegularizationResponse, status_code=status.HTTP_201_CREATED)
def apply_regularization(
    data: RegularizationCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Submit a missed check-in / attendance regularization request."""
    return submit_regularization_request(data=data, current_user=current_user, db=db)


@attendance_router.get("/regularizations", response_model=List[RegularizationResponse])
def get_regularizations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List attendance regularization requests scoped by role."""
    return list_regularization_requests(current_user=current_user, db=db)


@attendance_router.patch("/regularizations/{request_id}/review", response_model=RegularizationResponse)
def review_regularization(
    request_id: int,
    data: RegularizationReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Approve or reject an attendance regularization request."""
    return review_regularization_request(request_id=request_id, data=data, current_user=current_user, db=db)

def _collect_manager_scope_user_ids(db: Session, manager_user: User) -> list[int]:
    company_clean = (manager_user.company_name or "").strip().lower()
    all_company_users = (
        db.query(User)
        .filter(func.lower(func.trim(User.company_name)) == company_clean)
        .all()
    )
    children_map: dict[int, list[int]] = {}
    for u in all_company_users:
        if u.manager_id is not None:
            children_map.setdefault(int(u.manager_id), []).append(int(u.id))

    visited: set[int] = set()
    stack: list[int] = list(children_map.get(int(manager_user.id), []))
    while stack:
        uid = stack.pop()
        if uid in visited or uid == int(manager_user.id):
            continue
        visited.add(uid)
        stack.extend(children_map.get(uid, []))
    return sorted(visited)


@attendance_router.get("/team/weekly-hours")
def get_team_weekly_hours_summary(
    week_offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    from datetime import timedelta as _td
    from src.attendance.weekend_policy import (
        compute_user_weekly_hours as _calc_wk_hrs,
        extract_department_name as _ext_dept,
        get_department_policy as _get_dpol,
        get_week_bounds_and_last_working_day as _get_wbounds,
        load_shift_config as _load_cfg,
    )

    role_val = str(getattr(current_user, "role_tier", "")).upper()
    if not any(k in role_val for k in ("ADMIN", "HR", "MANAGER", "TEAM_LEAD", "LEAD")):
        raise HTTPException(status_code=403, detail="Not authorized to view team weekly hours summary.")

    company_clean = (current_user.company_name or "").strip().lower()
    company_users = (
        db.query(User)
        .filter(func.lower(func.trim(User.company_name)) == company_clean)
        .all()
    )

    if "ADMIN" in role_val or "HR" in role_val:
        target_users = [u for u in company_users if int(u.id) != int(current_user.id)]
        scope_label = "Company-Wide"
    else:
        sub_ids = set(_collect_manager_scope_user_ids(db, current_user))
        target_users = [u for u in company_users if int(u.id) in sub_ids]
        scope_label = "Reporting Team"

    cfg = _load_cfg()
    shift_hrs = float(cfg.get("shift_hours", 8.0))
    now_dt = datetime.now(timezone.utc).replace(tzinfo=None)
    ref_date = now_dt.date() + _td(days=int(week_offset) * 7)

    members = []
    for u in sorted(target_users, key=lambda x: (x.full_name or "").lower()):
        dept = _ext_dept(u)
        d_pol = _get_dpol(cfg, dept)
        w_days = d_pol["weekend_days"]
        wk_start, wk_end, last_wd, work_days_cnt = _get_wbounds(ref_date, w_days)
        override_h = d_pol.get("weekly_target_hours")
        expected_h = round(
            float(override_h) if override_h is not None else (work_days_cnt * shift_hrs),
            2,
        )
        logged_h = _calc_wk_hrs(db, int(u.id), wk_start, wk_end, now_dt)
        shortfall_h = round(max(0.0, expected_h - logged_h), 2)

        members.append({
            "user_id": u.id,
            "employee_code": getattr(u, "employee_code", None),
            "full_name": u.full_name,
            "email": u.email,
            "role_tier": str(getattr(u, "role_tier", "")),
            "department": dept,
            "weekend_days": w_days,
            "weekend_count": len(w_days),
            "last_working_day": last_wd.isoformat() if last_wd else None,
            "logged_hours": logged_h,
            "expected_weekly_hours": expected_h,
            "shortfall_hours": shortfall_h,
            "status": "SHORTFALL" if shortfall_h > 0 else "ON_TRACK",
        })

    total_logged = round(sum(m["logged_hours"] for m in members), 2)
    total_expected = round(sum(m["expected_weekly_hours"] for m in members), 2)
    shortfall_members_count = sum(1 for m in members if m["shortfall_hours"] > 0)

    return {
        "scope": scope_label,
        "week_offset": int(week_offset),
        "reference_date": ref_date.isoformat(),
        "total_members": len(members),
        "shortfall_members_count": shortfall_members_count,
        "total_logged_hours": total_logged,
        "total_expected_hours": total_expected,
        "members": members,
    }
