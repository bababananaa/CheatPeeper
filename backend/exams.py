# teacher routes for setting up exams
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from auth import get_user_by_email, require_teacher
from database import get_db
from models import Exam, ExamSession, Question, User
from schemas import AssignedStudent, AssignStudent, ExamData, ExamSummary, QuestionData, TeacherExam

router = APIRouter(prefix="/exams", tags=["exams"])


# another teacher's exam gets the same 404 as a missing one, so ids can't be probed
# lock=True makes other requests for this exam wait until we commit (Postgres only)
def get_own_exam(db: Session, exam_id: int, teacher: User, lock: bool = False) -> Exam:
    exam = db.get(Exam, exam_id, with_for_update=lock)

    if exam is None or exam.teacher_id != teacher.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exam not found")

    return exam


def has_started(db: Session, exam_id: int) -> bool:
    query = select(ExamSession.id).where(
        ExamSession.exam_id == exam_id,
        ExamSession.started_at.is_not(None),
    )
    return db.scalars(query).first() is not None


@router.post("", response_model=TeacherExam, status_code=status.HTTP_201_CREATED)
def create_exam(data: ExamData, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = Exam(
        teacher_id=teacher.id,
        title=data.title,
        starts_at=data.starts_at,
        ends_at=data.ends_at,
        questions=[Question(**question.model_dump()) for question in data.questions],
    )
    db.add(exam)
    db.commit()
    return exam


@router.get("", response_model=list[ExamSummary])
def list_exams(teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return db.scalars(select(Exam).where(Exam.teacher_id == teacher.id).order_by(Exam.id)).all()


@router.get("/{exam_id}", response_model=TeacherExam)
def get_exam(exam_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    return get_own_exam(db, exam_id, teacher)


# replaces the whole exam; once a student has started, the questions must stay as they are
@router.put("/{exam_id}", response_model=TeacherExam)
def update_exam(exam_id: int, data: ExamData, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher, lock=True)

    current_questions = [QuestionData.model_validate(question) for question in exam.questions]

    if data.questions != current_questions:
        if has_started(db, exam.id):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Questions are locked because a student has started this exam",
            )
        exam.questions = [Question(**question.model_dump()) for question in data.questions]

    exam.title = data.title
    exam.starts_at = data.starts_at
    exam.ends_at = data.ends_at
    db.commit()
    return exam


@router.post("/{exam_id}/students", response_model=AssignedStudent, status_code=status.HTTP_201_CREATED)
def assign_student(exam_id: int, data: AssignStudent, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher)
    student = get_user_by_email(db, data.email)

    # unverified accounts are refused because nobody has proven they own the address
    if student is None or student.role != "student" or not student.is_verified:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No verified student with that email",
        )

    db.add(ExamSession(exam_id=exam.id, student_id=student.id))

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Student is already assigned")

    return student


@router.get("/{exam_id}/students", response_model=list[AssignedStudent])
def list_assigned_students(exam_id: int, teacher: User = Depends(require_teacher), db: Session = Depends(get_db)):
    exam = get_own_exam(db, exam_id, teacher)
    query = (
        select(User)
        .join(ExamSession, ExamSession.student_id == User.id)
        .where(ExamSession.exam_id == exam.id)
        .order_by(User.email)
    )
    return db.scalars(query).all()
