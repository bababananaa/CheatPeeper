# one-time upgrade for databases made before gaze flags were tied to exam sessions
# the old flags used made-up session ids, so they can't be linked to real sessions;
# they're kept, untouched, in a table called gaze_flags_old
# usage (from the backend folder): python upgrade_gaze_flags.py
from sqlalchemy import Engine, Integer, inspect, text

from database import engine
from models import Base


def upgrade(engine: Engine) -> str:
    with engine.begin() as connection:
        inspector = inspect(connection)

        if inspector.has_table("gaze_flags"):
            columns = {column["name"]: column["type"] for column in inspector.get_columns("gaze_flags")}

            if isinstance(columns["exam_session_id"], Integer):
                # still create any other tables that are missing
                Base.metadata.create_all(connection)
                return "gaze_flags is already up to date"

            connection.execute(text("ALTER TABLE gaze_flags RENAME TO gaze_flags_old"))
            Base.metadata.create_all(connection)
            return "Upgraded. Old flags are kept in gaze_flags_old"

        Base.metadata.create_all(connection)
        return "Created the missing tables"


if __name__ == "__main__":
    print(upgrade(engine))
