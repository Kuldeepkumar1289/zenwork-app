from datetime import date, datetime, time, timedelta
from typing import Any, Dict, List
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session

from src.attendance.models import Attendance, LeaveRequest, LeaveRequestStatus
from src.notifications.email_service import send_email_alert
from src.user.models import User

DEFAULT_SHIFT_START = "08:00"
DEFAULT_SHIFT_END = "20:00"
DEFAULT_TZ = "Asia/Kolkata"


def _parse_hhmm(value: str | None, fallback: str) -> time:
    raw = (value or fallback).strip()
    try:
        parts = raw.split(":")
        return time(int(parts[0]), int(parts[1]))
    except Exception:
        f_parts = fallback.split(":")
        return time(int(f_parts[0]), int(f_parts[1]))


def get_company_shift_policy(company_obj: Any = None) -> Dict[str, Any]:
    start_str = getattr(company_obj, "shift_start", None) or DEFAULT_SHIFT_START
    end_str = getattr(company_obj, "shift_end", None) or DEFAULT_SHIFT_END
    tz_name = getattr(company_obj, "timezone", None) or DEFAULT_TZ
    try:
        ZoneInfo(tz_name)
    except Exception:
        tz_name = DEFAULT_TZ

    return {
        "shift_start": start_str,
        "shift_end": end_str,
        "timezone": tz_name,
        "start_time": _parse_hhmm(start_str, DEFAULT_SHIFT_START),
        "end_time": _parse_hhmm(end_str, DEFAULT_SHIFT_END),
    }


def _in_window(now_t: time, target_t: time, minutes: int = 15) -> bool:
    start_dt = datetime.combine(date.today(), target_t)
    end_dt = start_dt + timedelta(minutes=minutes)
    cur_dt = datetime.combine(date.today(), now_t)
    return start_dt <= cur_dt <= end_dt


def get_due_shift_notifications(
    current_user: User,
    db: Session,
    company_obj: Any = None,
    sent_types_today: set[str] | None = None,
) -> List[Dict[str, str]]:
    policy = get_company_shift_policy(company_obj)
    tz = ZoneInfo(policy["timezone"])
    now_local = datetime.now(tz)
    today_local = now_local.date()
    now_t = now_local.time().replace(second=0, microsecond=0)

    sent = sent_types_today or set()
    due: List[Dict[str, str]] = []

    approved_today = db.query(LeaveRequest).filter(
        LeaveRequest.user_id == current_user.id,
        LeaveRequest.status == LeaveRequestStatus.APPROVED,
        LeaveRequest.start_date <= today_local,
        LeaveRequest.end_date >= today_local,
    ).first()

    att = db.query(Attendance).filter(
        Attendance.user_id == current_user.id,
        Attendance.date == today_local,
    ).first()

    if (
        "CHECK_IN" not in sent
        and att is None
        and approved_today is None
        and _in_window(now_t, policy["start_time"], minutes=15)
    ):
        due.append({
            "type": "CHECK_IN",
            "title": "Shift Check-In Reminder",
            "message": f"Company shift ({policy['shift_start']} - {policy['shift_end']}) check-in window is active.",
            "action": "check_in",
            "shift_start": policy["shift_start"],
            "shift_end": policy["shift_end"],
        })

    if (
        "CHECK_OUT" not in sent
        and att is not None
        and att.punch_in is not None
        and att.punch_out is None
        and _in_window(now_t, policy["end_time"], minutes=15)
    ):
        due.append({
            "type": "CHECK_OUT",
            "title": "Shift Check-Out Reminder",
            "message": f"Company shift end ({policy['shift_end']}) is active. Please check out.",
            "action": "check_out",
            "shift_start": policy["shift_start"],
            "shift_end": policy["shift_end"],
        })

    return due


def dispatch_shift_reminder_channels(
    notification: Dict[str, str],
    current_user: User,
    send_email: bool = True,
) -> Dict[str, object]:
    email_sent = False
    if send_email and current_user.email:
        html_body = f"""
        <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
          <h3 style="color:#1E6B52;margin-top:0;">{notification["title"]}</h3>
          <p>Hi <b>{current_user.full_name}</b>,</p>
          <p>{notification["message"]}</p>
          <p style="font-size:12px;color:#64748b;">Shift Window: {notification["shift_start"]} - {notification["shift_end"]}</p>
        </div>
        """
        email_sent = send_email_alert(
            to_email=current_user.email,
            subject=notification["title"],
            html_body=html_body,
        )

    return {
        **notification,
        "channel": "in_app_and_email",
        "email_sent": email_sent,
    }