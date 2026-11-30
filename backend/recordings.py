from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from auth import require_student, require_teacher
from database import get_db
from exams import get_own_exam
from models import ExamSession, SessionRecording, User

router = APIRouter(tags=["recordings"])

RECORDINGS_DIR = Path(__file__).resolve().parent / "recordings"
MAX_FILE_SIZE = 50 * 1024 * 1024


@router.post("/sessions/{session_id}/recording", status_code=201)
def save_recording(
    session_id: int,
    file: UploadFile = File(...),
    student: User = Depends(require_student),
    db: Session = Depends(get_db),
):
    session = db.get(ExamSession, session_id)

    if session is None or session.student_id != student.id:
        raise HTTPException(404, "Session not found")

    if session.started_at is None:
        raise HTTPException(409, "Session has not started")

    existing = db.scalar(
        select(SessionRecording).where(
            SessionRecording.exam_session_id == session_id
        )
    )

    if existing:
        raise HTTPException(409, "Recording already exists")

    formats = {
        "video/webm": ".webm",
        "video/mp4": ".mp4",
    }

    if file.content_type not in formats:
        raise HTTPException(415, "Unsupported video format")

    data = file.file.read(MAX_FILE_SIZE + 1)

    if len(data) > MAX_FILE_SIZE:
        raise HTTPException(413, "Recording is too large")

    if not data:
        raise HTTPException(400, "Recording is empty")

    RECORDINGS_DIR.mkdir(mode=0o700, exist_ok=True)

    filename = uuid4().hex + formats[file.content_type]
    path = RECORDINGS_DIR / filename

    recording = SessionRecording(
        exam_session_id=session_id,
        file_path=filename,
        content_type=file.content_type,
        file_size=len(data),
    )

    try:
        with path.open("xb") as output:
            path.chmod(0o600)
            output.write(data)

        db.add(recording)
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise

    return {
        "id": recording.id,
        "session_id": session_id,
        "file_size": recording.file_size,
    }


@router.get("/sessions/{session_id}/recording")
def get_recording(
    session_id: int,
    teacher: User = Depends(require_teacher),
    db: Session = Depends(get_db),
):
    session = db.get(ExamSession, session_id)

    if session is None:
        raise HTTPException(404, "Session not found")

    get_own_exam(db, session.exam_id, teacher)

    recording = db.scalar(
        select(SessionRecording).where(
            SessionRecording.exam_session_id == session_id
        )
    )

    if recording is None:
        raise HTTPException(404, "Recording not found")

    path = (RECORDINGS_DIR / recording.file_path).resolve()

    if path.parent != RECORDINGS_DIR.resolve() or not path.is_file():
        raise HTTPException(404, "Recording file not found")

    return FileResponse(
        path,
        media_type=recording.content_type,
        headers={"Cache-Control": "no-store"},
    )