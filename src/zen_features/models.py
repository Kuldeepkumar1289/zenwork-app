from datetime import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from src.utils.db import Base


class ClientMagicLink(Base):
    __tablename__ = "client_magic_links"

    id = Column(Integer, primary_key=True, index=True)
    token = Column(String(120), unique=True, index=True, nullable=False)
    title = Column(String(180), nullable=False)
    company_name = Column(String(150), index=True, nullable=False)
    task_ids_json = Column(Text, nullable=False)
    created_by_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    expires_at = Column(DateTime, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    creator = relationship("User", foreign_keys=[created_by_id])


class PeerKudos(Base):
    __tablename__ = "peer_kudos"

    id = Column(Integer, primary_key=True, index=True)
    company_name = Column(String(150), index=True, nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    receiver_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    badge = Column(String(50), nullable=False)  # BLOCKER_BUSTER, CLEAN_DELIVERY, FAST_REVIEWER, TEAM_ANCHOR
    message = Column(String(300), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    sender = relationship("User", foreign_keys=[sender_id])
    receiver = relationship("User", foreign_keys=[receiver_id])