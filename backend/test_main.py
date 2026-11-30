import os
import tempfile
from datetime import datetime, timedelta, timezone

# point the app at a throwaway SQLite db before anything loads backend/.env
# (load_dotenv doesn't override variables that are already set)
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256"

import pytest
from fastapi.testclient import TestClient

import mailer
import make_teacher
from database import SessionLocal, engine
from main import app
from models import Base, User

client = TestClient(app)

USER = {"username": "ava", "email": "ava@ufl.edu", "password": "password123"}

# latest verification code "emailed" to each address
sent_codes = {}


# fresh empty tables for every test, and catch codes instead of emailing them
@pytest.fixture(autouse=True)
def setup(monkeypatch):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    sent_codes.clear()
    monkeypatch.setattr(mailer, "send_verification_email", lambda to, code: sent_codes.update({to: code}))


def signup_and_verify():
    client.post("/users", json=USER)
    client.post("/auth/verify-email", json={"email": USER["email"], "code": sent_codes[USER["email"]]})


# signs up, verifies, logs in, returns the header for protected routes
def auth_header():
    signup_and_verify()
    token = client.post("/auth/login", data=USER).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_home():
    assert client.get("/").status_code == 200


def test_health():
    assert client.get("/health").status_code == 200


@pytest.mark.skipif(engine.dialect.name != "postgresql", reason="uses a Postgres-only query")
def test_db_check():
    assert client.get("/db-check").status_code == 200


def test_create_user():
    assert client.post("/users", json=USER).status_code == 201


@pytest.mark.parametrize("email", [
    "ava@gmail.com",
    "ava@fakeufl.edu",
    "ava@ufl.edu.example.com",
    "ava@cise.ufl.edu",
])
def test_reject_non_ufl_email(email):
    response = client.post("/users", json={**USER, "email": email})
    assert response.status_code == 422


def test_ufl_email_is_not_case_sensitive():
    response = client.post("/users", json={**USER, "email": "AVA@UFL.EDU"})
    assert response.status_code == 201
    assert response.json()["email"] == "ava@ufl.edu"


def test_verify_email():
    client.post("/users", json=USER)
    response = client.post("/auth/verify-email", json={"email": USER["email"], "code": sent_codes[USER["email"]]})
    assert response.status_code == 200


def test_resend_code():
    client.post("/users", json=USER)
    assert client.post("/auth/resend-code", json={"email": USER["email"]}).status_code == 200


def test_login():
    signup_and_verify()
    # login takes form data, not JSON
    assert client.post("/auth/login", data=USER).status_code == 200


def test_reject_wrong_password():
    signup_and_verify()
    response = client.post("/auth/login", data={**USER, "password": "wrongpassword"})
    assert response.status_code == 401
    assert "access_token" not in response.json()


def test_reject_expired_code():
    client.post("/users", json=USER)

    # backdate the expiry so the test doesn't have to wait for it
    with SessionLocal() as db:
        db.get(User, 1).verification_code_expires = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    # the code itself is right, so only the expiry can be why it fails
    response = client.post("/auth/verify-email", json={"email": USER["email"], "code": sent_codes[USER["email"]]})
    assert response.status_code == 400

    with SessionLocal() as db:
        assert not db.get(User, 1).is_verified


def test_get_me():
    assert client.get("/users/me", headers=auth_header()).status_code == 200


def test_get_user():
    assert client.get("/users/1", headers=auth_header()).status_code == 200


OTHER_USER = {"username": "sam", "email": "sam@ufl.edu", "password": "password123"}


# looking up your own account is covered by test_get_user above
@pytest.mark.parametrize("user_id", [2, 999])
def test_student_cannot_look_up_others(user_id):
    headers = auth_header()
    client.post("/users", json=OTHER_USER)
    assert client.get(f"/users/{user_id}", headers=headers).status_code == 403


@pytest.mark.parametrize("user_id, expected_status", [(2, 200), (999, 404)])
def test_teacher_can_look_up_others(user_id, expected_status):
    headers = auth_header()
    client.post("/users", json=OTHER_USER)
    make_teacher.main([USER["email"]])
    assert client.get(f"/users/{user_id}", headers=headers).status_code == expected_status


def get_role(user_id):
    with SessionLocal() as db:
        return db.get(User, user_id).role


def test_make_teacher_ignores_email_case():
    signup_and_verify()
    make_teacher.main(["AVA@UFL.EDU"])
    assert get_role(1) == "teacher"


def test_make_teacher_rejects_unverified_user():
    client.post("/users", json=USER)

    with pytest.raises(SystemExit, match="verified"):
        make_teacher.main([USER["email"]])

    assert get_role(1) == "student"


def test_make_teacher_rejects_unknown_email():
    with pytest.raises(SystemExit, match="No user"):
        make_teacher.main(["nobody@ufl.edu"])


FLAG = {
    "exam_session_id": "exam-1",
    "direction": "left",
    "duration_ms": 2000,
    "flagged_at": "2026-01-01T12:00:00.000Z",
}


def test_create_gaze_flag():
    response = client.post("/gaze/flag", json=FLAG, headers=auth_header())
    assert response.status_code == 201


@pytest.mark.parametrize("field, value", [
    ("exam_session_id", ""),
    ("direction", "center"),
    ("duration_ms", -1),
    ("flagged_at", "2026-01-01T12:00:00"),
])
def test_reject_bad_gaze_flag(field, value):
    response = client.post("/gaze/flag", json={**FLAG, field: value}, headers=auth_header())
    assert response.status_code == 422


# numbered tests 1201-1205, updated for UF emails and logged-in user lookup

# 1201: successful user registration
def test_1201_register_user_successfully():
    response = client.post("/users", json=USER)

    assert response.status_code == 201

    data = response.json()
    assert data["username"] == USER["username"]
    assert data["email"] == USER["email"]
    assert data["role"] == "student"
    assert "password" not in data
    assert "password_hash" not in data


# 1202: retrieve existing user
def test_1202_retrieve_existing_user():
    headers = auth_header()

    response = client.get("/users/1", headers=headers)

    assert response.status_code == 200
    assert response.json()["id"] == 1
    assert response.json()["username"] == USER["username"]
    assert response.json()["email"] == USER["email"]


# 1203: retrieve nonexistent user (only teachers can look up other ids)
def test_1203_nonexistent_user_returns_404():
    headers = auth_header()
    make_teacher.main([USER["email"]])

    response = client.get("/users/999999", headers=headers)

    assert response.status_code == 404
    assert response.json()["detail"] == "User not found"


# 1204: reject duplicate usernames and emails
def test_1204_duplicate_username_or_email_returns_409():
    assert client.post("/users", json=USER).status_code == 201

    # try using the existing username with a different email
    duplicate_username = {**USER, "email": "another@ufl.edu"}
    assert client.post("/users", json=duplicate_username).status_code == 409

    # try using a different username with the existing email
    duplicate_email = {**USER, "username": "another"}
    assert client.post("/users", json=duplicate_email).status_code == 409


# 1205: reject invalid email
def test_1205_invalid_email_returns_422():
    response = client.post("/users", json={**USER, "email": "not-an-email"})

    assert response.status_code == 422

