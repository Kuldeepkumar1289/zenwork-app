import json
import secrets
from datetime import datetime, timezone, timedelta
from sqlalchemy import func, or_
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from src.utils.db import get_db
from src.utils.dependencies import get_current_user
from src.user.models import User
from src.tasks.models import Task
from src.attendance.models import Attendance, LeaveRequest
from src.queries.models import InterDepartmentQuery, QueryStatus, QueryPriority
from src.communications.models import DirectMessage
from src.zen_features.models import ClientMagicLink, PeerKudos
from src.zen_features.dtos import (
    FocusStartRequest,
    MemberCapacityItem,
    BlockerEscalateRequest,
    QueryUnlockRequest,
    ChatToTaskRequest,
    MagicLinkCreateRequest,
    KudosCreateRequest,
)

def _active_attendance_by_user(company_ids: list[int], db: Session) -> dict[int, Attendance]:
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    utc_today = now_utc.date()
    ist_today = (now_utc + timedelta(hours=5, minutes=30)).date()
    shift_cutoff = now_utc - timedelta(hours=18)

    rows = (
        db.query(Attendance)
        .filter(
            Attendance.user_id.in_(company_ids),
            or_(
                Attendance.date.in_([utc_today, ist_today]),
                (Attendance.punch_out.is_(None)) & (Attendance.punch_in >= shift_cutoff),
            ),
        )
        .order_by(Attendance.id.asc())
        .all()
    )
    return {row.user_id: row for row in rows}

zen_router = APIRouter(prefix="/zen", tags=["Zenwork Power Suite"])

PRIORITY_WEIGHTS = {
    "CRITICAL": 30,
    "HIGH": 25,
    "MEDIUM": 15,
    "LOW": 10,
}


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def norm(val) -> str:
    return str(getattr(val, "value", val) or "").upper()


# 1. SMART WORKLOAD & BURNOUT SHIELD + ZEN DEEP FOCUS MODE
@zen_router.get("/capacity", response_model=List[MemberCapacityItem])
def get_team_capacity(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = utc_now()
    today = now.date()

    members = (
        db.query(User)
        .filter(User.company_name == current_user.company_name)
        .order_by(User.full_name.asc())
        .all()
    )
    member_ids = [m.id for m in members]

    tasks = (
        db.query(Task)
        .filter(Task.assigned_to_id.in_(member_ids))
        .all()
        if member_ids else []
    )
    today_att = (
        db.query(Attendance)
        .filter(Attendance.user_id.in_(member_ids), Attendance.date == today)
        .all()
        if member_ids else []
    )
    today_leaves = (
        db.query(LeaveRequest)
        .filter(
            LeaveRequest.user_id.in_(member_ids),
            LeaveRequest.start_date <= today,
            LeaveRequest.end_date >= today,
        )
        .all()
        if member_ids else []
    )

    att_map = _active_attendance_by_user(company_ids, db)    leave_map = {}
    for lv in today_leaves:
        if norm(lv.status) == "APPROVED":
            leave_map[lv.user_id] = norm(lv.leave_type)

    result: List[MemberCapacityItem] = []
    for m in members:
        active_tasks = [
            t for t in tasks
            if t.assigned_to_id == m.id and norm(t.status) != "COMPLETED"
        ]
        raw_load = sum(PRIORITY_WEIGHTS.get(norm(t.priority), 15) for t in active_tasks)
        workload_pct = min(100, raw_load)

        approved_leave = leave_map.get(m.id)
        att = att_map.get(member.id)
        if att and att.punch_out is None:
            presence = "CHECKED_IN"

        if approved_leave == "WFH":
            presence = "WFH"
        elif approved_leave:
            presence = "ON_LEAVE"
        elif att and att.punch_out is None:
            presence = "CHECKED_IN"
        else:
            presence = "OFFLINE"

        if presence == "ON_LEAVE":
            availability = "ON_LEAVE"
        elif workload_pct >= 75:
            availability = "OVERLOADED"
        elif workload_pct >= 45:
            availability = "BALANCED"
        else:
            availability = "AVAILABLE"

        in_focus = bool(m.focus_until and m.focus_until > now)

        result.append(
            MemberCapacityItem(
                user_id=m.id,
                full_name=m.full_name,
                designation=m.designation or "Team Member",
                role_tier=norm(m.role_tier),
                active_tasks=len(active_tasks),
                workload_pct=workload_pct,
                availability=availability,
                presence=presence,
                in_focus=in_focus,
                focus_label=m.focus_label if in_focus else None,
                focus_until=m.focus_until if in_focus else None,
            )
        )
    return result


@zen_router.post("/focus/start")
def start_deep_focus(
    data: FocusStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    until = utc_now() + timedelta(minutes=data.minutes)
    current_user.focus_until = until
    current_user.focus_label = data.label.strip() or "Deep Focus"
    db.commit()
    return {
        "in_focus": True,
        "focus_label": current_user.focus_label,
        "focus_until": until.isoformat() + "Z",
        "minutes": data.minutes,
    }


@zen_router.post("/focus/stop")
def stop_deep_focus(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.focus_until = None
    current_user.focus_label = None
    db.commit()
    return {"in_focus": False}


# 2. AUTO BLOCKER-TO-QUERY LOOP & CHAT-TO-TASK ENGINE
@zen_router.post("/tasks/{task_id}/escalate-blocker")
def escalate_task_to_query(
    task_id: int,
    data: BlockerEscalateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found.")

    task.status = "BLOCKED"
    task.updated_at = utc_now()

    query = InterDepartmentQuery(
        title=f"[Blocker] {task.title}",
        description=data.blocker_reason.strip(),
        target_department=data.target_department.strip(),
        priority=QueryPriority.HIGH,
        status=QueryStatus.OPEN,
        task_id=task.id,
        raised_by_id=current_user.id,
        assigned_to_id=data.assigned_to_id,
    )
    db.add(query)
    db.commit()
    db.refresh(query)

    return {
        "message": "Task marked BLOCKED and auto-linked helpdesk query created.",
        "task_id": task.id,
        "task_status": norm(task.status),
        "query_id": query.id,
        "target_department": query.target_department,
    }


@zen_router.post("/queries/{query_id}/resolve-and-unlock")
def resolve_query_and_unlock_task(
    query_id: int,
    data: QueryUnlockRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(InterDepartmentQuery).filter(InterDepartmentQuery.id == query_id).first()
    if not query:
        raise HTTPException(status_code=404, detail="Query not found.")

    query.status = QueryStatus.RESOLVED
    query.resolution_notes = data.resolution_notes.strip()
    query.resolved_at = utc_now()

    unlocked_task_id = None
    if query.task_id:
        linked_task = db.query(Task).filter(Task.id == query.task_id).first()
        if linked_task and norm(linked_task.status) == "BLOCKED":
            linked_task.status = "IN_PROGRESS"
            linked_task.updated_at = utc_now()
            unlocked_task_id = linked_task.id

    db.commit()
    return {
        "message": "Query resolved." + (" Linked task automatically unlocked to IN_PROGRESS." if unlocked_task_id else ""),
        "query_id": query.id,
        "unlocked_task_id": unlocked_task_id,
    }


@zen_router.post("/chat-to-task")
def convert_chat_message_to_task(
    data: ChatToTaskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assignee = (
        db.query(User)
        .filter(User.id == data.assigned_to_id, User.company_name == current_user.company_name)
        .first()
    )
    if not assignee:
        raise HTTPException(status_code=404, detail="Assignee not found in your workspace.")

    source_text = (data.description or "").strip()
    if data.message_id:
        msg = db.query(DirectMessage).filter(DirectMessage.id == data.message_id).first()
        if not msg:
            raise HTTPException(status_code=404, detail="Chat message not found.")
        source_text = msg.message_text or source_text

    if not source_text and not data.title:
        raise HTTPException(status_code=400, detail="Provide a message_id or task title.")

    final_title = (data.title or source_text[:90]).strip()
    now = utc_now()
    new_task = Task(
        title=final_title,
        description=source_text or f"Converted from workspace chat by {current_user.full_name}",
        priority=data.priority.upper(),
        status="TODO",
        due_date=now + timedelta(hours=data.due_in_hours),
        created_by_id=current_user.id,
        assigned_to_id=assignee.id,
        created_at=now,
        updated_at=now,
    )
    db.add(new_task)
    db.commit()
    db.refresh(new_task)

    return {
        "message": f"Task created and assigned to {assignee.full_name}.",
        "task_id": new_task.id,
        "title": new_task.title,
        "assigned_to": assignee.full_name,
    }


# 3. ZERO-MEETING AUTO-EOD & MORNING PULSE
@zen_router.get("/pulse/eod-draft")
def get_auto_eod_draft(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = utc_now()
    today = now.date()
    start_of_day = datetime(today.year, today.month, today.day)

    att = (
        db.query(Attendance)
        .filter(Attendance.user_id == current_user.id, Attendance.date == today)
        .first()
    )
    logged_hours = 0.0
    if att:
        if att.punch_out:
            logged_hours = att.total_hours or 0.0
        elif att.punch_in:
            in_t = att.punch_in.replace(tzinfo=None) if att.punch_in.tzinfo else att.punch_in
            logged_hours = round(max(0.0, (now - in_t).total_seconds() / 3600.0), 2)

    my_tasks = db.query(Task).filter(Task.assigned_to_id == current_user.id).all()
    completed_today = [
        t.title for t in my_tasks
        if norm(t.status) == "COMPLETED" and t.updated_at and t.updated_at >= start_of_day
    ]
    in_progress = [t.title for t in my_tasks if norm(t.status) in ("IN_PROGRESS", "PENDING_REVIEW")]
    blocked = [t.title for t in my_tasks if norm(t.status) == "BLOCKED"]

    summary_lines = [
        f"Logged {logged_hours}h today.",
        f"Completed ({len(completed_today)}): {', '.join(completed_today) if completed_today else 'None'}.",
        f"Active ({len(in_progress)}): {', '.join(in_progress[:3]) if in_progress else 'None'}.",
    ]
    if blocked:
        summary_lines.append(f"Blockers ({len(blocked)}): {', '.join(blocked)}.")

    return {
        "date": str(today),
        "logged_hours": logged_hours,
        "completed_today": completed_today,
        "in_progress": in_progress,
        "blocked": blocked,
        "auto_checkout_note": " ".join(summary_lines),
    }


@zen_router.get("/pulse/morning-digest")
def get_morning_digest(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = utc_now()
    today = now.date()
    yesterday = now - timedelta(hours=24)
    next_24h = now + timedelta(hours=24)

    members = db.query(User).filter(User.company_name == current_user.company_name).all()
    member_ids = [m.id for m in members]

    att_today = (
        db.query(Attendance)
        .filter(Attendance.user_id.in_(member_ids), Attendance.date == today, Attendance.punch_out.is_(None))
        .all()
        if member_ids else []
    )
    leaves_today = (
        db.query(LeaveRequest)
        .filter(LeaveRequest.user_id.in_(member_ids), LeaveRequest.start_date <= today, LeaveRequest.end_date >= today)
        .all()
        if member_ids else []
    )
    wfh_count = sum(1 for lv in leaves_today if norm(lv.status) == "APPROVED" and norm(lv.leave_type) == "WFH")
    leave_count = sum(1 for lv in leaves_today if norm(lv.status) == "APPROVED" and norm(lv.leave_type) != "WFH")

    company_tasks = (
        db.query(Task)
        .filter(Task.assigned_to_id.in_(member_ids))
        .all()
        if member_ids else []
    )
    completed_24h = sum(
        1 for t in company_tasks
        if norm(t.status) == "COMPLETED" and t.updated_at and t.updated_at >= yesterday
    )
    due_soon = [
        {"id": t.id, "title": t.title, "priority": norm(t.priority)}
        for t in company_tasks
        if norm(t.status) != "COMPLETED" and t.due_date and t.due_date <= next_24h
    ]
    blocked_count = sum(1 for t in company_tasks if norm(t.status) == "BLOCKED")

    return {
        "company_name": current_user.company_name,
        "team_total": len(members),
        "checked_in_now": len(att_today),
        "wfh_today": wfh_count,
        "on_leave_today": leave_count,
        "completed_last_24h": completed_24h,
        "blocked_tasks": blocked_count,
        "due_within_24h": due_soon[:5],
        "headline": (
            f"{len(att_today)}/{len(members)} checked in | {wfh_count} WFH | "
            f"{completed_24h} tasks done in 24h | {len(due_soon)} due soon"
        ),
    }


# 4. CLIENT MAGIC PROGRESS LINK (ZERO-LOGIN READ-ONLY PORTAL)
@zen_router.post("/magic-links")
def create_client_magic_link(
    data: MagicLinkCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if norm(current_user.role_tier) not in ("ADMIN", "MANAGER", "TEAM_LEAD"):
        raise HTTPException(status_code=403, detail="Only Admin, Manager, or Team Lead can share client links.")

    company_user_ids = [
        u.id for u in db.query(User.id).filter(User.company_name == current_user.company_name).all()
    ]
    if data.task_ids:
        valid_tasks = (
            db.query(Task.id)
            .filter(Task.id.in_(data.task_ids), Task.assigned_to_id.in_(company_user_ids))
            .all()
        )
        selected_ids = [t.id for t in valid_tasks]
    else:
        all_tasks = db.query(Task.id).filter(Task.assigned_to_id.in_(company_user_ids)).all()
        selected_ids = [t.id for t in all_tasks]

    token = secrets.token_urlsafe(24)
    expires_at = utc_now() + timedelta(days=data.expires_in_days)

    link = ClientMagicLink(
        token=token,
        title=data.title.strip(),
        company_name=current_user.company_name,
        task_ids_json=json.dumps(selected_ids),
        created_by_id=current_user.id,
        expires_at=expires_at,
        is_active=True,
    )
    db.add(link)
    db.commit()
    db.refresh(link)

    return {
        "id": link.id,
        "title": link.title,
        "token": link.token,
        "task_count": len(selected_ids),
        "expires_at": link.expires_at.isoformat() + "Z",
    }


@zen_router.get("/magic-links")
def list_client_magic_links(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    links = (
        db.query(ClientMagicLink)
        .filter(ClientMagicLink.company_name == current_user.company_name, ClientMagicLink.is_active == True)
        .order_by(ClientMagicLink.created_at.desc())
        .all()
    )
    return [
        {
            "id": lk.id,
            "title": lk.title,
            "token": lk.token,
            "task_count": len(json.loads(lk.task_ids_json or "[]")),
            "expires_at": lk.expires_at.isoformat() + "Z",
        }
        for lk in links
    ]


@zen_router.delete("/magic-links/{link_id}")
def revoke_client_magic_link(
    link_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    link = (
        db.query(ClientMagicLink)
        .filter(ClientMagicLink.id == link_id, ClientMagicLink.company_name == current_user.company_name)
        .first()
    )
    if not link:
        raise HTTPException(status_code=404, detail="Magic link not found.")
    link.is_active = False
    db.commit()
    return {"message": "Client magic link revoked."}


@zen_router.get("/public/portal/{token}")
def view_public_client_portal(token: str, db: Session = Depends(get_db)):
    """Zero-login read-only client milestone view (exposes no internal chats, emails, or attendance)."""
    now = utc_now()
    link = (
        db.query(ClientMagicLink)
        .filter(ClientMagicLink.token == token, ClientMagicLink.is_active == True)
        .first()
    )
    if not link or link.expires_at < now:
        raise HTTPException(status_code=404, detail="This client progress link has expired or been revoked.")

    task_ids = json.loads(link.task_ids_json or "[]")
    tasks = db.query(Task).filter(Task.id.in_(task_ids)).all() if task_ids else []

    total = len(tasks)
    completed = sum(1 for t in tasks if norm(t.status) == "COMPLETED")
    in_progress = sum(1 for t in tasks if norm(t.status) in ("IN_PROGRESS", "PENDING_REVIEW"))
    blocked = sum(1 for t in tasks if norm(t.status) == "BLOCKED")
    progress_pct = round((completed / total) * 100) if total else 0

    return {
        "company_name": link.company_name,
        "portal_title": link.title,
        "expires_at": link.expires_at.isoformat() + "Z",
        "progress_pct": progress_pct,
        "summary": {
            "total": total,
            "completed": completed,
            "in_progress": in_progress,
            "blocked": blocked,
        },
        "deliverables": [
            {
                "title": t.title,
                "status": norm(t.status),
                "priority": norm(t.priority),
                "due_date": t.due_date.isoformat() + "Z" if t.due_date else None,
            }
            for t in tasks
        ],
    }


# 5. POSITIVE GAMIFICATION: PEER KUDOS & ON-TIME STREAK
@zen_router.post("/kudos", status_code=status.HTTP_201_CREATED)
def send_peer_kudos(
    data: KudosCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.receiver_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot send kudos to yourself.")

    receiver = (
        db.query(User)
        .filter(User.id == data.receiver_id, User.company_name == current_user.company_name)
        .first()
    )
    if not receiver:
        raise HTTPException(status_code=404, detail="Teammate not found in your company.")

    kudos = PeerKudos(
        company_name=current_user.company_name,
        sender_id=current_user.id,
        receiver_id=receiver.id,
        badge=data.badge.upper().strip(),
        message=data.message.strip(),
    )
    db.add(kudos)
    db.commit()
    db.refresh(kudos)

    return {
        "id": kudos.id,
        "badge": kudos.badge,
        "receiver_name": receiver.full_name,
        "message": kudos.message,
    }


@zen_router.get("/kudos/leaderboard")
def get_kudos_and_streaks(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    members = db.query(User).filter(User.company_name == current_user.company_name).all()
    user_map = {m.id: m for m in members}
    member_ids = list(user_map.keys())

    all_kudos = (
        db.query(PeerKudos)
        .filter(PeerKudos.company_name == current_user.company_name)
        .order_by(PeerKudos.created_at.desc())
        .all()
    )
    completed_tasks = (
        db.query(Task)
        .filter(Task.assigned_to_id.in_(member_ids))
        .order_by(Task.updated_at.desc())
        .all()
        if member_ids else []
    )

    leaderboard = []
    for m in members:
        kudos_received = [k for k in all_kudos if k.receiver_id == m.id]
        m_done = [t for t in completed_tasks if t.assigned_to_id == m.id and norm(t.status) == "COMPLETED"]
        streak = 0
        for t in m_done:
            if t.due_date and t.updated_at and t.updated_at <= t.due_date:
                streak += 1
            else:
                break

        score = (len(kudos_received) * 10) + (streak * 5)
        leaderboard.append({
            "user_id": m.id,
            "full_name": m.full_name,
            "designation": m.designation or "Member",
            "kudos_count": len(kudos_received),
            "on_time_streak": streak,
            "zen_points": score,
        })

    leaderboard.sort(key=lambda x: x["zen_points"], reverse=True)

    recent_feed = [
        {
            "id": k.id,
            "sender_name": user_map[k.sender_id].full_name if k.sender_id in user_map else "Teammate",
            "receiver_name": user_map[k.receiver_id].full_name if k.receiver_id in user_map else "Teammate",
            "badge": k.badge,
            "message": k.message,
            "created_at": k.created_at.isoformat() + "Z" if k.created_at else None,
        }
        for k in all_kudos[:10]
    ]

    return {"leaderboard": leaderboard, "recent_kudos": recent_feed}