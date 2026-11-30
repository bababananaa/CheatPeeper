# decides when gaze flags are worth a teacher's attention
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from models import Alert, GazeFlag
from schemas import to_utc

# this many flags within this long raises an alert
ALERT_FLAG_COUNT = 3
ALERT_WINDOW = timedelta(minutes=5)


# call after adding a flag, while the session row is locked; caller commits
def check_for_alert(db: Session, session_id: int) -> None:
    db.flush()  # so the new flag is counted

    now = datetime.now(timezone.utc)
    since = now - ALERT_WINDOW

    last_alert = db.scalar(select(func.max(Alert.created_at)).where(Alert.exam_session_id == session_id))

    # flags that already caused an alert aren't counted again
    if last_alert is not None:
        since = max(since, to_utc(last_alert))

    # uses the server's received_at, never the time the browser sent
    count = db.scalar(
        select(func.count()).where(GazeFlag.exam_session_id == session_id, GazeFlag.received_at > since)
    )

    if count >= ALERT_FLAG_COUNT:
        db.add(Alert(exam_session_id=session_id, flag_count=count, created_at=now))
