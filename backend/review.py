# teacher routes for reviewing how students did
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from auth import require_teacher
from database import get_db
from exams import get_own_exam
from models import Alert, Exam, ExamSession, GazeFlag, User
from schemas import ExamAlert, StudentResult, StudentResultDetail
from student import session_status

router = APIRouter(prefix="/exams", tags=["review"])


def build_result(db: Session, exam: Exam, session: ExamSession, student: User) -> StudentResult:
    flag_count = db.scalar(select(func.count()).where(GazeFlag.exam_session_id == session.id))

    alert_count = db.scalar(select(func.count()).where(Alert.exam_session_id == session.id))

    return StudentResult(
        student_id=student.id,
        username=student.username,
        email=student.email,
        status=session_status(session),
        started_at=session.started_at,
        submitted_at=session.submitted_at,
        score=session.score,
        question_count=len(exam.questions),
        flag_count=flag_count,
        alert_count=alert_count,
    )


@router.get("/{exam_id}/results", response_model=list[StudentResult])
def list_results(exam_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher)
    query = (
        select(ExamSession, User)
        .join(User, ExamSession.student_id == User.id)
        .where(ExamSession.exam_id == exam.id)
        .order_by(User.email)
    )
    return [build_result(db, exam, session, student) for session, student in db.execute(query)]


@router.get("/{exam_id}/results/{student_id}", response_model=StudentResultDetail)
def get_result(exam_id: int, student_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher)
    query = select(ExamSession).where(ExamSession.exam_id == exam.id, ExamSession.student_id == student_id)
    session = db.scalars(query).first()

    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student isn't assigned to this exam")

    flags = db.scalars(
        select(GazeFlag).where(GazeFlag.exam_session_id == session.id).order_by(GazeFlag.id)
    ).all()

    alerts = db.scalars(select(Alert).where(Alert.exam_session_id == session.id).order_by(Alert.id)).all()

    return StudentResultDetail(
        **build_result(db, exam, session, db.get(User, student_id)).model_dump(),
        questions=exam.questions,
        answers=session.answers,
        flags=flags,
        alerts=alerts,
    )


def alerts_for_exam(db: Session, exam_id: int) -> list[ExamAlert]:
    query = (
        select(Alert, User)
        .join(ExamSession, Alert.exam_session_id == ExamSession.id)
        .join(User, ExamSession.student_id == User.id)
        .where(ExamSession.exam_id == exam_id)
        .order_by(Alert.id)
    )
    return [
        ExamAlert(
            id=alert.id,
            flag_count=alert.flag_count,
            created_at=alert.created_at,
            exam_session_id=alert.exam_session_id,
            student_id=student.id,
            username=student.username,
        )
        for alert, student in db.execute(query)
    ]


@router.get("/{exam_id}/alerts", response_model=list[ExamAlert])
def list_alerts(exam_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher)
    return alerts_for_exam(db, exam.id)
