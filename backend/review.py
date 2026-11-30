# teacher routes for reviewing how students did
import asyncio

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from auth import get_current_user, require_teacher
from database import SessionLocal, get_db
from exams import get_own_exam
from models import Alert, Exam, ExamSession, GazeFlag, User
from schemas import ExamAlert, StudentResult, StudentResultDetail
from student import session_status

router = APIRouter(prefix="/exams", tags=["review"])

ALERT_POLL_SECONDS = 2  # how often the live connection checks for new alerts
LOGIN_TIMEOUT_SECONDS = 10  # how long a new connection has to send its token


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
        session_id=session.id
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


# the exam's alerts, or None if this token may not see them
def alerts_if_allowed(token: str, exam_id: int) -> list[ExamAlert] | None:
    with SessionLocal() as db:
        try:
            teacher = require_teacher(get_current_user(token=token, db=db))
            get_own_exam(db, exam_id, teacher)
        except HTTPException:
            return None

        return alerts_for_exam(db, exam_id)


# live alerts for the teacher's screen. browsers can't set headers on a WebSocket, and a
# token in the URL would end up in logs, so the first message must be {"token": "..."}
# it then sends every alert so far, followed by new ones as they happen
# it checks the database rather than keeping alerts in memory, so it still works
# when the server runs as more than one process
@router.websocket("/{exam_id}/alerts/live")
async def live_alerts(websocket: WebSocket, exam_id: int):
    await websocket.accept()

    try:
        message = await asyncio.wait_for(websocket.receive_json(), LOGIN_TIMEOUT_SECONDS)
        token = message["token"]

        if not isinstance(token, str):
            raise TypeError("token must be text")
    except WebSocketDisconnect:
        return
    except (TimeoutError, ValueError, KeyError, TypeError):
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # tracked by id: "newer than the last id" could skip an alert that was saved late
    sent: set[int] = set()

    try:
        while True:
            # checked every time, so access ends when the token expires
            alerts = await run_in_threadpool(alerts_if_allowed, token, exam_id)

            if alerts is None:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return

            for alert in alerts:
                if alert.id not in sent:
                    await websocket.send_json(alert.model_dump(mode="json"))
                    sent.add(alert.id)

            # wait before checking again, while noticing if the teacher disconnects
            try:
                incoming = await asyncio.wait_for(websocket.receive(), ALERT_POLL_SECONDS)

                if incoming["type"] == "websocket.disconnect":
                    return
            except TimeoutError:
                pass
    except WebSocketDisconnect:
        return
