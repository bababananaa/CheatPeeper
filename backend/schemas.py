from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    StrictInt,
    StringConstraints,
    model_validator,
)


# stored lowercase so emails aren't case-sensitive
LowerEmail = Annotated[EmailStr, AfterValidator(str.lower)]


def require_ufl(email: str) -> str:
    if not email.endswith("@ufl.edu"):
        raise ValueError("must be a @ufl.edu email")
    return email


class UserCreate(BaseModel):
    # no "@" so a username can never match someone's email at login
    username: str = Field(min_length=3, max_length=50, pattern=r"^[A-Za-z0-9_.-]+$")
    email: Annotated[LowerEmail, AfterValidator(require_ufl)]
    password: str = Field(min_length=8)


class UserResponse(BaseModel):
    id: int
    username: str
    email: EmailStr
    role: str
    is_verified: bool

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class VerifyEmail(BaseModel):
    email: LowerEmail
    code: str


class ResendCode(BaseModel):
    email: LowerEmail


class GazeFlagCreate(BaseModel):
    exam_session_id: int
    direction: Literal["left", "right", "down", "away"]
    duration_ms: int = Field(ge=0)
    flagged_at: AwareDatetime


# text that can't be empty or only spaces
NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]

# exam times must include a time zone and are stored as UTC
UtcInput = Annotated[AwareDatetime, AfterValidator(lambda value: value.astimezone(timezone.utc))]


# always respond in UTC: Postgres returns times in the database's time zone,
# and SQLite drops the zone (what we stored was UTC)
def to_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


UtcOutput = Annotated[datetime, AfterValidator(to_utc)]


class QuestionData(BaseModel):
    text: NonBlank
    choices: list[NonBlank] = Field(min_length=2, max_length=10)
    correct_choice: int = Field(ge=0)  # position in choices, starting at 0

    model_config = ConfigDict(from_attributes=True)

    @model_validator(mode="after")
    def correct_choice_exists(self):
        if self.correct_choice >= len(self.choices):
            raise ValueError("correct_choice must point to one of the choices")
        return self


# used to both create and edit an exam
class ExamData(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
    starts_at: UtcInput
    ends_at: UtcInput
    questions: list[QuestionData] = Field(min_length=1, max_length=200)

    @model_validator(mode="after")
    def ends_after_start(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class ExamSummary(BaseModel):
    id: int
    title: str
    starts_at: UtcOutput
    ends_at: UtcOutput

    model_config = ConfigDict(from_attributes=True)


# includes the correct answers, so only ever return this to the exam's teacher
class TeacherExam(ExamSummary):
    questions: list[QuestionData]


class AssignStudent(BaseModel):
    email: LowerEmail


class AssignedStudent(BaseModel):
    id: int
    username: str
    email: EmailStr

    model_config = ConfigDict(from_attributes=True)

SessionStatus = Literal["not_started", "in_progress", "submitted"]


# an assigned exam as the student sees it in their list; no questions yet
class StudentExam(ExamSummary):
    status: SessionStatus


# deliberately has no correct_choice, so the answers are never sent to students
class StudentQuestion(BaseModel):
    text: str
    choices: list[str]

    model_config = ConfigDict(from_attributes=True)


class StartedExam(BaseModel):
    session_id: int  # send this as exam_session_id with gaze flags
    title: str
    ends_at: UtcOutput
    questions: list[StudentQuestion]


# one entry per question, in order: the position of the chosen choice, or null if skipped
class SubmitAnswers(BaseModel):
    answers: list[StrictInt | None]

# one assigned student's progress, for the exam's teacher
class StudentResult(BaseModel):
    student_id: int
    username: str
    email: EmailStr
    status: SessionStatus
    started_at: UtcOutput | None
    submitted_at: UtcOutput | None
    score: int | None  # null until submitted
    question_count: int
    flag_count: int
    alert_count: int  # above 0 means this attempt is flagged for review
    session_id: int


class FlagResult(BaseModel):
    direction: str
    duration_ms: int
    flagged_at: UtcOutput  # from the student's browser
    received_at: UtcOutput | None  # from the server

    model_config = ConfigDict(from_attributes=True)


class AlertResult(BaseModel):
    id: int
    flag_count: int
    created_at: UtcOutput

    model_config = ConfigDict(from_attributes=True)


# everything about one student's attempt; includes correct answers, so teacher only
class StudentResultDetail(StudentResult):
    questions: list[QuestionData]
    answers: list[int | None] | None  # null until submitted
    flags: list[FlagResult]
    alerts: list[AlertResult]


# an alert in an exam-wide list, saying which student it's about
class ExamAlert(AlertResult):
    exam_session_id: int
    student_id: int
    username: str
