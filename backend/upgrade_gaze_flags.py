# brings an existing database up to date; safe to run more than once
#  - gaze flags from before exam sessions used made-up ids, so they can't be linked to
#    real sessions; they're kept, untouched, in a table called gaze_flags_old
#  - adds the received_at column if it's missing
# usage (from the backend folder): python upgrade_gaze_flags.py
from sqlalchemy import Engine, Integer, inspect, text

from database import engine
from models import Base, GazeFlag


def upgrade(engine: Engine) -> str:
    message = "The database is up to date"

    with engine.begin() as connection:
        inspector = inspect(connection)

        if inspector.has_table("gaze_flags"):
            columns = {column["name"]: column["type"] for column in inspector.get_columns("gaze_flags")}

            if not isinstance(columns["exam_session_id"], Integer):
                connection.execute(text("ALTER TABLE gaze_flags RENAME TO gaze_flags_old"))
                message = "Upgraded. Old flags are kept in gaze_flags_old"
            elif "received_at" not in columns:
                column_type = GazeFlag.received_at.type.compile(dialect=engine.dialect)
                connection.execute(text(f"ALTER TABLE gaze_flags ADD COLUMN received_at {column_type}"))
                message = "Upgraded. Added received_at to gaze_flags"

        # creates any tables that are still missing
        Base.metadata.create_all(connection)

    return message


if __name__ == "__main__":
    print(upgrade(engine))
