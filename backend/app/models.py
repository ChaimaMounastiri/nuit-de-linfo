from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(160), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    auth_provider: Mapped[str] = mapped_column(String(32), default="jwt", nullable=False)
    external_sub: Mapped[str | None] = mapped_column(String(160), unique=True, nullable=True)
    avatar_id: Mapped[str] = mapped_column(String(32), default="croupier", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    pack_states: Mapped[list["PlayerPackState"]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class PlayerPackState(Base):
    __tablename__ = "player_pack_states"
    __table_args__ = (UniqueConstraint("user_id", "pack_id", name="uq_user_pack"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    pack_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    tokens: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    level: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    total_earned: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    total_staked: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    pity_counter: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    draw_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    preferred_level: Mapped[str] = mapped_column(String(24), default="auto", nullable=False)
    mastery_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    flipped_ids_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    collected_ids_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    claimed_synergies_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

    user: Mapped["User"] = relationship(back_populates="pack_states")


class GameEventLog(Base):
    __tablename__ = "game_event_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    pack_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CustomGeneratedCard(Base):
    __tablename__ = "custom_generated_cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    pack_id: Mapped[str] = mapped_column(String(80), index=True, nullable=False)
    card_id: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    source: Mapped[str] = mapped_column(String(40), default="sklearn-fallback", nullable=False)
    card_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
