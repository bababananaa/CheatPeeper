# teacher routes for reviewing how students did
from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from auth import require_teacher
from database import get_db
from exams import get_own_exam
from models import Exam, ExamSession, GazeFlag, User
from schemas import StudentResult
from student import session_status

router = APIRouter(prefix="/exams", tags=["review"])


def build_result(db: Session, exam: Exam, session: ExamSession, student: User) -> StudentResult:
    flag_count = db.scalar(select(func.count()).where(GazeFlag.exam_session_id == session.id))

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
