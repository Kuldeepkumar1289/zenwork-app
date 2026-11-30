from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class FocusStartRequest(BaseModel):
    minutes: int = Field(default=45, ge=10, le=180)
    label: str = Field(default="Deep Work Sprint", max_length=120)


class MemberCapacityItem(BaseModel):
    user_id: int
    full_name: str
    designation: str
    role_tier: str
    active_tasks: int
    workload_pct: int
    availability: str  # AVAILABLE, BALANCED, OVERLOADED, ON_LEAVE
    presence: str      # CHECKED_IN, WFH, ON_LEAVE, OFFLINE
    in_focus: bool
    focus_label: Optional[str] = None
    focus_until: Optional[datetime] = None


class BlockerEscalateRequest(BaseModel):
    target_department: str = Field(..., min_length=2, max_length=100)
    blocker_reason: str = Field(..., min_length=3, max_length=1000)
    assigned_to_id: Optional[int] = None


class QueryUnlockRequest(BaseModel):
    resolution_notes: str = Field(..., min_length=2, max_length=1000)


class ChatToTaskRequest(BaseModel):
    message_id: Optional[int] = None
    title: Optional[str] = None
    description: Optional[str] = None
    assigned_to_id: int
    priority: str = "MEDIUM"
    due_in_hours: int = Field(default=24, ge=1, le=720)


class MagicLinkCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=180)
    task_ids: List[int] = Field(default_factory=list)
    expires_in_days: int = Field(default=7, ge=1, le=90)


class KudosCreateRequest(BaseModel):
    receiver_id: int
    badge: str = Field(default="BLOCKER_BUSTER", max_length=50)
    message: str = Field(..., min_length=3, max_length=300)