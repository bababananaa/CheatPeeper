# makes an existing, verified user a teacher
# there's deliberately no API route for this, so only someone with database access can do it
# usage (from the backend folder): python make_teacher.py someone@ufl.edu
import sys

from sqlalchemy.orm import Session

from auth import get_user_by_email
from database import SessionLocal


def make_teacher(db: Session, email: str) -> None:
    user = get_user_by_email(db, email.lower())

    if user is None:
        raise ValueError(f"No user with email {email}")

    # unverified means nobody has proven they own this address
    if not user.is_verified:
        raise ValueError(f"{email} hasn't verified their email yet")

    user.role = "teacher"
    db.commit()


def main(args: list[str]) -> None:
    if len(args) != 1:
        sys.exit("usage: python make_teacher.py <email>")

    with SessionLocal() as db:
        try:
            make_teacher(db, args[0])
        except ValueError as error:
            sys.exit(str(error))

    print(f"{args[0]} is now a teacher")


if __name__ == "__main__":
    main(sys.argv[1:])
