# student routes for taking an exam
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import require_student
from database import get_db
from models import Exam, ExamSession, User
from schemas import StartedExam, StudentExam, SubmitAnswers, to_utc

router = APIRouter(prefix="/my/exams", tags=["taking exams"])


def conflict(detail: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)


# the times always come from the server's clock, never from the student's browser
def check_exam_is_open(exam: Exam) -> None:
    now = datetime.now(timezone.utc)

    if now < to_utc(exam.starts_at):
        raise conflict("This exam hasn't opened yet")

    if now >= to_utc(exam.ends_at):
        raise conflict("This exam has closed")


# used for gaze flags: the session must be this user's, started, unsubmitted and still open
# the session stays locked until the caller commits, so flags are handled one at a time
def require_open_session(db: Session, session_id: int, user: User) -> None:
    session = db.get(ExamSession, session_id, with_for_update=True)

    if session is None or session.student_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam session not found")

    if session.started_at is None or session.submitted_at is not None:
        raise conflict("This exam session isn't in progress")

    check_exam_is_open(db.get(Exam, session.exam_id))


def session_status(session: ExamSession) -> str:
    if session.submitted_at is not None:
        return "submitted"

    if session.started_at is not None:
        return "in_progress"

    return "not_started"


# locks both rows until we commit (Postgres only; SQLite ignores the locks):
#  - the exam gets a shared lock, so students don't wait on each other,
#    but a teacher can't change the questions while someone is starting
#  - the session gets an exclusive lock, so two submits can't both succeed
def lock_my_exam(db: Session, exam_id: int, student: User) -> tuple[Exam, ExamSession]:
    exam = db.get(Exam, exam_id, with_for_update={"read": True})
    query = (
        select(ExamSession)
        .where(ExamSession.exam_id == exam_id, ExamSession.student_id == student.id)
        .with_for_update()
    )
    session = db.scalars(query).first()

    # unassigned exams look the same as missing ones
    if exam is None or session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found")

    return exam, session


@router.get("", response_model=list[StudentExam])
def list_my_exams(student: User = Depends(require_student), db: Session = Depends(get_db)):
    query = (
        select(Exam, ExamSession)
        .join(ExamSession, ExamSession.exam_id == Exam.id)
        .where(ExamSession.student_id == student.id)
        .order_by(Exam.starts_at, Exam.id)
    )
    results = []

    for exam, session in db.execute(query):
        results.append(StudentExam(
            id=exam.id,
            title=exam.title,
            starts_at=exam.starts_at,
            ends_at=exam.ends_at,
            status=session_status(session),
        ))

    return results


# safe to call again after a page refresh: it returns the same session and questions
@router.post("/{exam_id}/start", response_model=StartedExam)
def start_exam(exam_id: int, student: User = Depends(require_student), db: Session = Depends(get_db)):
    exam, session = lock_my_exam(db, exam_id, student)

    if session.submitted_at is not None:
        raise conflict("You've already submitted this exam")

    check_exam_is_open(exam)

    if session.started_at is None:
        session.started_at = datetime.now(timezone.utc)

    # build the response before committing, while the locks are still held
    response = StartedExam(
        session_id=session.id,
        title=exam.title,
        ends_at=exam.ends_at,
        questions=exam.questions,
    )
    db.commit()
    return response


# the score is saved for the teacher and not sent back to the student
@router.post("/{exam_id}/submit")
def submit_exam(exam_id: int, data: SubmitAnswers, student: User = Depends(require_student), db: Session = Depends(get_db)):
    exam, session = lock_my_exam(db, exam_id, student)

    if session.started_at is None:
        raise conflict("Start the exam before submitting")

    if session.submitted_at is not None:
        raise conflict("You've already submitted this exam")

    check_exam_is_open(exam)

    if len(data.answers) != len(exam.questions):
        raise HTTPException(status_code=422, detail="Send one answer (or null) for each question")

    pairs = list(zip(data.answers, exam.questions))

    if any(answer is not None and not 0 <= answer < len(question.choices) for answer, question in pairs):
        raise HTTPException(status_code=422, detail="An answer doesn't match any choice")

    session.answers = data.answers
    session.score = sum(answer == question.correct_choice for answer, question in pairs)
    session.submitted_at = datetime.now(timezone.utc)
    db.commit()

    return {"detail": "Exam submitted"}
