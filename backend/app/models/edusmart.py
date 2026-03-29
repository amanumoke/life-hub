from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import String, Text, Boolean, DateTime, ForeignKey, func, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class LessonPack(Base):
    __tablename__ = "lesson_packs"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200))
    subject: Mapped[str] = mapped_column(String(80), index=True)
    grade: Mapped[str] = mapped_column(String(32), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    content_url: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    offline_ready: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    quizzes: Mapped[list["Quiz"]] = relationship("Quiz", back_populates="lesson_pack")


class Quiz(Base):
    __tablename__ = "quizzes"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    lesson_pack_id: Mapped[int] = mapped_column(ForeignKey("lesson_packs.id"))
    question: Mapped[str] = mapped_column(Text)
    choices_json: Mapped[list] = mapped_column(JSON)
    correct_index: Mapped[int] = mapped_column(default=0)

    lesson_pack: Mapped["LessonPack"] = relationship("LessonPack", back_populates="quizzes")
