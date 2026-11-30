from datetime import datetime, timezone

from sqlalchemy import JSON, Boolean, DateTime, String, Integer, ForeignKey, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

class Base(DeclarativeBase):
    pass



class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    email: Mapped[str] = mapped_column(String(250), unique=True)
    username: Mapped[str] = mapped_column(String(50), unique=True)
    password_hash: Mapped[str] = mapped_column(String(250))
    role: Mapped[str] = mapped_column(String(20), default="student")

    # email verification (set at signup, cleared once the code is entered)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verification_code_hash: Mapped[str | None] = mapped_column(String(250))
    verification_code_expires: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verification_attempts: Mapped[int] = mapped_column(Integer, default=0)


class GazeFlag(Base):
    __tablename__ = "gaze_flags"
    id:              Mapped[int]      = mapped_column(Integer, primary_key=True)
    user_id:         Mapped[int]      = mapped_column(Integer, ForeignKey("users.id"))
    exam_session_id: Mapped[int]      = mapped_column(Integer, ForeignKey("exam_sessions.id"))
    direction:       Mapped[str]      = mapped_column(String(20))
    duration_ms:     Mapped[int]      = mapped_column(Integer)
    flagged_at:      Mapped[datetime] = mapped_column(DateTime(timezone=True))  # student's clock
    # server's clock, so a student can't fake it; null only for flags saved before this column existed
    received_at:     Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    teacher_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    title: Mapped[str] = mapped_column(String(200))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    questions: Mapped[list["Question"]] = relationship(order_by="Question.id", cascade="all, delete-orphan")


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    exam_id: Mapped[int] = mapped_column(Integer, ForeignKey("exams.id"))
    text: Mapped[str] = mapped_column(Text)
    choices: Mapped[list[str]] = mapped_column(JSON)
    correct_choice: Mapped[int] = mapped_column(Integer)  # position in choices, starting at 0


# one per assigned student; assigning creates it, so there's no separate assignments table
class ExamSession(Base):
    __tablename__ = "exam_sessions"
    __table_args__ = (UniqueConstraint("exam_id", "student_id"),)  # one attempt each

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    exam_id: Mapped[int] = mapped_column(Integer, ForeignKey("exams.id"))
    student_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"))
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    answers: Mapped[list[int | None] | None] = mapped_column(JSON)
    score: Mapped[int | None] = mapped_column(Integer)


# raised when a session collects several gaze flags close together; see alerts.py
# it means "worth a look by the teacher", not that the student cheated
class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    exam_session_id: Mapped[int] = mapped_column(Integer, ForeignKey("exam_sessions.id"))
    flag_count: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class SessionRecording(Base):
    __tablename__ = "session_recordings"

    id: Mapped[int] = mapped_column(
        Integer, primary_key=True
    )
    exam_session_id: Mapped[int] = mapped_column(
        Integer,
        ForeignKey("exam_sessions.id"),
        unique=True
    )
    file_path: Mapped[str] = mapped_column(String(500))
    content_type: Mapped[str] = mapped_column(String(100))
    file_size: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc)
    )