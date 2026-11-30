import os
import tempfile
from datetime import datetime, timedelta, timezone

# point the app at a throwaway SQLite db before anything loads backend/.env
# (load_dotenv doesn't override variables that are already set)
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-long-enough-for-hs256"

import pytest
from fastapi.testclient import TestClient
from fastapi import WebSocketDisconnect
from sqlalchemy import text

import mailer
import make_teacher
import review
import upgrade_gaze_flags
from database import SessionLocal, engine
from main import app
from models import Alert, Base, ExamSession, GazeFlag, User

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
    "exam_session_id": 1,
    "direction": "left",
    "duration_ms": 2000,
    "flagged_at": "2026-01-01T12:00:00.000Z",
}


@pytest.mark.parametrize("field, value", [
    ("exam_session_id", "exam-1"),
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


EXAM = {
    "title": "Midterm",
    "starts_at": "2026-01-01T09:00:00-05:00",
    "ends_at": "2026-01-01T10:00:00-05:00",
    "questions": [
        {"text": "2 + 2?", "choices": ["3", "4"], "correct_choice": 1},
        {"text": "3 + 3?", "choices": ["6", "7"], "correct_choice": 0},
    ],
}

NEW_QUESTIONS = [{"text": "1 + 1?", "choices": ["2", "3"], "correct_choice": 0}]


# signs up and verifies someone other than USER, returns their auth header
def other_header(user=OTHER_USER):
    client.post("/users", json=user)
    client.post("/auth/verify-email", json={"email": user["email"], "code": sent_codes[user["email"]]})
    token = client.post("/auth/login", data=user).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def teacher_header():
    headers = auth_header()
    make_teacher.main([USER["email"]])
    return headers


# a teacher with one exam; returns (headers, exam id)
def teacher_with_exam():
    headers = teacher_header()
    exam_id = client.post("/exams", json=EXAM, headers=headers).json()["id"]
    return headers, exam_id


def test_teacher_can_create_and_view_exam():
    headers, exam_id = teacher_with_exam()
    exam = client.get(f"/exams/{exam_id}", headers=headers).json()
    assert exam["title"] == "Midterm"
    assert exam["questions"] == EXAM["questions"]
    # sent as 9:00 at UTC-5, returned as the same moment in UTC
    assert exam["starts_at"] == "2026-01-01T14:00:00Z"
    assert [item["id"] for item in client.get("/exams", headers=headers).json()] == [exam_id]


@pytest.mark.parametrize("method, path, body", [
    ("POST", "/exams", EXAM),
    ("GET", "/exams", None),
    ("GET", "/exams/1", None),
    ("PUT", "/exams/1", EXAM),
    ("POST", "/exams/1/students", {"email": "sam@ufl.edu"}),
    ("GET", "/exams/1/students", None),
])
def test_exam_routes_are_teacher_only(method, path, body):
    assert client.request(method, path, json=body).status_code == 401
    assert client.request(method, path, json=body, headers=auth_header()).status_code == 403


@pytest.mark.parametrize("method, suffix, body", [
    ("GET", "", None),
    ("PUT", "", EXAM),
    ("POST", "/students", {"email": "sam@ufl.edu"}),
    ("GET", "/students", None),
])
def test_teacher_cannot_touch_another_teachers_exam(method, suffix, body):
    _, exam_id = teacher_with_exam()
    intruder = other_header()
    make_teacher.main([OTHER_USER["email"]])

    response = client.request(method, f"/exams/{exam_id}{suffix}", json=body, headers=intruder)
    assert response.status_code == 404
    assert client.get("/exams", headers=intruder).json() == []


@pytest.mark.parametrize("changes", [
    {"title": "   "},
    {"title": "x" * 201},
    {"starts_at": "2026-01-01T09:00:00"},
    {"ends_at": EXAM["starts_at"]},
    {"questions": []},
    {"questions": [{"text": " ", "choices": ["a", "b"], "correct_choice": 0}]},
    {"questions": [{"text": "q", "choices": ["a"], "correct_choice": 0}]},
    {"questions": [{"text": "q", "choices": ["a", " "], "correct_choice": 0}]},
    {"questions": [{"text": "q", "choices": ["a", "b"], "correct_choice": 2}]},
    {"questions": [{"text": "q", "choices": ["a", "b"], "correct_choice": -1}]},
])
def test_reject_bad_exam(changes):
    response = client.post("/exams", json={**EXAM, **changes}, headers=teacher_header())
    assert response.status_code == 422


def test_teacher_can_edit_exam_before_anyone_starts():
    headers, exam_id = teacher_with_exam()
    changed = {**EXAM, "title": "Final", "questions": NEW_QUESTIONS}
    assert client.put(f"/exams/{exam_id}", json=changed, headers=headers).status_code == 200

    exam = client.get(f"/exams/{exam_id}", headers=headers).json()
    assert exam["title"] == "Final"
    assert exam["questions"] == NEW_QUESTIONS


def test_questions_lock_once_a_student_starts():
    headers, student, exam_id = assigned_student()
    assert client.post(f"/my/exams/{exam_id}/start", headers=student).status_code == 200

    changed = {**open_exam(), "title": "Changed", "questions": NEW_QUESTIONS}
    assert client.put(f"/exams/{exam_id}", json=changed, headers=headers).status_code == 409
    exam = client.get(f"/exams/{exam_id}", headers=headers).json()
    assert exam["title"] == "Midterm"  # a rejected edit changes nothing
    assert exam["questions"] == EXAM["questions"]

    # times can still change, e.g. to give more time
    extended = open_exam(ends_in=timedelta(hours=2))
    assert client.put(f"/exams/{exam_id}", json=extended, headers=headers).status_code == 200


def test_teacher_can_assign_student_once():
    headers, exam_id = teacher_with_exam()
    other_header()
    url = f"/exams/{exam_id}/students"

    assert client.post(url, json={"email": "SAM@UFL.EDU"}, headers=headers).status_code == 201
    assert client.post(url, json={"email": OTHER_USER["email"]}, headers=headers).status_code == 409
    assert [s["email"] for s in client.get(url, headers=headers).json()] == [OTHER_USER["email"]]


@pytest.mark.parametrize("email", [
    "nobody@ufl.edu",
    "sam@ufl.edu",  # signed up but never verified
    USER["email"],  # a teacher, not a student
])
def test_only_verified_students_can_be_assigned(email):
    headers, exam_id = teacher_with_exam()
    client.post("/users", json=OTHER_USER)
    response = client.post(f"/exams/{exam_id}/students", json={"email": email}, headers=headers)
    assert response.status_code == 404


# EXAM with times relative to now, so students can take it
def open_exam(starts_in=timedelta(hours=-1), ends_in=timedelta(hours=1)):
    now = datetime.now(timezone.utc)
    return {**EXAM, "starts_at": (now + starts_in).isoformat(), "ends_at": (now + ends_in).isoformat()}


# a teacher with an open exam and one assigned student; returns (teacher, student, exam id)
def assigned_student(**times):
    teacher = teacher_header()
    exam_id = client.post("/exams", json=open_exam(**times), headers=teacher).json()["id"]
    student = other_header()
    client.post(f"/exams/{exam_id}/students", json={"email": OTHER_USER["email"]}, headers=teacher)
    return teacher, student, exam_id


# changes the exam's times through the teacher route
def move_exam(teacher, exam_id, **times):
    response = client.put(f"/exams/{exam_id}", json=open_exam(**times), headers=teacher)
    assert response.status_code == 200


def start(student, exam_id):
    return client.post(f"/my/exams/{exam_id}/start", headers=student)


def submit(student, exam_id, answers):
    return client.post(f"/my/exams/{exam_id}/submit", json={"answers": answers}, headers=student)


def send_flag(headers, session_id):
    return client.post("/gaze/flag", json={**FLAG, "exam_session_id": session_id}, headers=headers)


def saved_session():
    with SessionLocal() as db:
        return db.query(ExamSession).one()


NOT_OPEN_YET = {"starts_in": timedelta(hours=1), "ends_in": timedelta(hours=2)}
CLOSED = {"starts_in": timedelta(hours=-2), "ends_in": timedelta(hours=-1)}


def test_student_sees_only_assigned_exams():
    teacher, student, exam_id = assigned_student()
    client.post("/exams", json=open_exam(), headers=teacher)  # not assigned to anyone

    exams = client.get("/my/exams", headers=student).json()
    assert [(exam["id"], exam["status"]) for exam in exams] == [(exam_id, "not_started")]
    assert "questions" not in exams[0]


@pytest.mark.parametrize("method, path, body", [
    ("GET", "/my/exams", None),
    ("POST", "/my/exams/1/start", None),
    ("POST", "/my/exams/1/submit", {"answers": []}),
])
def test_taking_routes_are_student_only(method, path, body):
    assert client.request(method, path, json=body).status_code == 401
    assert client.request(method, path, json=body, headers=teacher_header()).status_code == 403


@pytest.mark.parametrize("exam_id", [1, 999])
def test_unassigned_student_cannot_start_or_submit(exam_id):
    teacher_with_exam()
    outsider = other_header()
    assert start(outsider, exam_id).status_code == 404
    assert submit(outsider, exam_id, [1, 0]).status_code == 404


def test_start_returns_questions_without_correct_answers():
    _, student, exam_id = assigned_student()
    response = start(student, exam_id)

    assert response.status_code == 200
    assert response.json()["questions"] == [
        {"text": q["text"], "choices": q["choices"]} for q in EXAM["questions"]
    ]
    assert "correct_choice" not in response.text
    assert client.get("/my/exams", headers=student).json()[0]["status"] == "in_progress"


def test_starting_again_keeps_the_same_session():
    _, student, exam_id = assigned_student()
    first = start(student, exam_id).json()
    started_at = saved_session().started_at

    assert start(student, exam_id).json() == first
    assert saved_session().started_at == started_at


@pytest.mark.parametrize("times", [NOT_OPEN_YET, CLOSED])
def test_cannot_start_outside_the_exam_times(times):
    _, student, exam_id = assigned_student(**times)
    assert start(student, exam_id).status_code == 409
    assert saved_session().started_at is None


@pytest.mark.parametrize("answers, score", [
    ([1, 0], 2),
    ([1, 1], 1),
    ([0, None], 0),
])
def test_submit_saves_answers_and_score_without_showing_it(answers, score):
    _, student, exam_id = assigned_student()
    start(student, exam_id)
    response = submit(student, exam_id, answers)

    assert response.status_code == 200
    assert response.json() == {"detail": "Exam submitted"}
    session = saved_session()
    assert (session.answers, session.score) == (answers, score)
    assert session.submitted_at is not None
    assert client.get("/my/exams", headers=student).json()[0]["status"] == "submitted"


@pytest.mark.parametrize("answers", [
    [1],
    [1, 0, 0],
    [2, 0],
    [-1, 0],
    ["1", 0],
    [True, 0],
])
def test_bad_answers_are_rejected_and_can_be_retried(answers):
    _, student, exam_id = assigned_student()
    start(student, exam_id)

    assert submit(student, exam_id, answers).status_code == 422
    assert saved_session().submitted_at is None
    assert submit(student, exam_id, [1, 0]).status_code == 200


def test_cannot_submit_before_starting():
    _, student, exam_id = assigned_student()
    assert submit(student, exam_id, [1, 0]).status_code == 409


def test_only_one_attempt():
    _, student, exam_id = assigned_student()
    start(student, exam_id)
    submit(student, exam_id, [1, 0])

    assert submit(student, exam_id, [0, 0]).status_code == 409
    assert start(student, exam_id).status_code == 409
    assert saved_session().score == 2


def test_cannot_submit_after_exam_closes():
    teacher, student, exam_id = assigned_student()
    start(student, exam_id)
    move_exam(teacher, exam_id, **CLOSED)

    assert submit(student, exam_id, [1, 0]).status_code == 409
    assert start(student, exam_id).status_code == 409
    assert saved_session().submitted_at is None


def test_gaze_flag_is_saved_for_own_session_in_progress():
    _, student, exam_id = assigned_student()
    session_id = start(student, exam_id).json()["session_id"]

    assert send_flag(student, session_id).status_code == 201
    # the current frontend sends the id as a string
    assert send_flag(student, str(session_id)).status_code == 201


def test_gaze_flag_rejects_missing_or_someone_elses_session():
    teacher, student, exam_id = assigned_student()
    session_id = start(student, exam_id).json()["session_id"]

    assert send_flag(student, 999).status_code == 404
    assert send_flag(teacher, session_id).status_code == 404


@pytest.mark.parametrize("state", ["not_started", "submitted", "closed"])
def test_gaze_flag_requires_session_in_progress(state):
    teacher, student, exam_id = assigned_student()

    if state != "not_started":
        start(student, exam_id)
    if state == "submitted":
        submit(student, exam_id, [1, 0])
    if state == "closed":
        move_exam(teacher, exam_id, **CLOSED)

    assert send_flag(student, saved_session().id).status_code == 409


def test_upgrade_keeps_old_gaze_flags():
    # recreate gaze_flags the way it used to look, with one old row in it
    with engine.begin() as connection:
        connection.execute(text("DROP TABLE gaze_flags"))
        connection.execute(text(
            "CREATE TABLE gaze_flags (id INTEGER PRIMARY KEY, exam_session_id VARCHAR(100))"
        ))
        connection.execute(text("INSERT INTO gaze_flags VALUES (1, 'exam-1')"))

    try:
        assert "gaze_flags_old" in upgrade_gaze_flags.upgrade(engine)
        assert "up to date" in upgrade_gaze_flags.upgrade(engine)  # safe to run twice

        with engine.connect() as connection:
            old = connection.execute(text("SELECT exam_session_id FROM gaze_flags_old")).scalars().all()
        assert old == ["exam-1"]

        # the new table works
        _, student, exam_id = assigned_student()
        session_id = start(student, exam_id).json()["session_id"]
        assert send_flag(student, session_id).status_code == 201
    finally:
        with engine.begin() as connection:
            connection.execute(text("DROP TABLE IF EXISTS gaze_flags_old"))


def get_results(teacher, exam_id):
    return client.get(f"/exams/{exam_id}/results", headers=teacher)


def test_results_follow_the_students_progress():
    teacher, student, exam_id = assigned_student()
    result = get_results(teacher, exam_id).json()[0]
    assert (result["email"], result["status"], result["score"]) == (OTHER_USER["email"], "not_started", None)
    assert (result["question_count"], result["flag_count"]) == (2, 0)

    session_id = start(student, exam_id).json()["session_id"]
    send_flag(student, session_id)
    result = get_results(teacher, exam_id).json()[0]
    assert (result["status"], result["flag_count"]) == ("in_progress", 1)

    submit(student, exam_id, [1, 1])
    result = get_results(teacher, exam_id).json()[0]
    assert (result["status"], result["score"]) == ("submitted", 1)
    assert result["submitted_at"].endswith("Z")


def test_students_cannot_see_results():
    _, student, exam_id = assigned_student()
    assert get_results(student, exam_id).status_code == 403
    assert client.get(f"/exams/{exam_id}/results").status_code == 401


# a second teacher, who doesn't own the exam
def another_teacher():
    user = {"username": "lee", "email": "lee@ufl.edu", "password": "password123"}
    headers = other_header(user)
    make_teacher.main([user["email"]])
    return headers


def test_other_teachers_cannot_see_results():
    _, _, exam_id = assigned_student()
    assert get_results(another_teacher(), exam_id).status_code == 404


def get_detail(headers, exam_id, student_id=2):
    return client.get(f"/exams/{exam_id}/results/{student_id}", headers=headers)


def test_result_detail_shows_answers_and_flags():
    teacher, student, exam_id = assigned_student()
    send_flag(student, start(student, exam_id).json()["session_id"])
    submit(student, exam_id, [1, None])

    detail = get_detail(teacher, exam_id).json()
    assert detail["answers"] == [1, None]
    assert detail["score"] == 1
    assert detail["questions"] == EXAM["questions"]
    # the server stamps its own time, whatever the browser claimed
    received = datetime.fromisoformat(detail["flags"][0]["received_at"])
    assert datetime.now(timezone.utc) - received < timedelta(minutes=1)
    assert [(flag["direction"], flag["duration_ms"]) for flag in detail["flags"]] == [("left", 2000)]


def test_result_detail_is_only_for_the_exams_teacher():
    _, student, exam_id = assigned_student()
    assert get_detail(student, exam_id).status_code == 403
    assert get_detail(another_teacher(), exam_id).status_code == 404


@pytest.mark.parametrize("student_id", [1, 999])
def test_result_detail_requires_an_assigned_student(student_id):
    teacher, _, exam_id = assigned_student()
    assert get_detail(teacher, exam_id, student_id).status_code == 404


def test_upgrade_adds_received_at_and_keeps_flags():
    _, student, exam_id = assigned_student()
    send_flag(student, start(student, exam_id).json()["session_id"])

    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE gaze_flags DROP COLUMN received_at"))

    assert "received_at" in upgrade_gaze_flags.upgrade(engine)
    assert "up to date" in upgrade_gaze_flags.upgrade(engine)

    with engine.connect() as connection:
        rows = connection.execute(text("SELECT direction, received_at FROM gaze_flags")).all()
    assert [tuple(row) for row in rows] == [("left", None)]


# a student in the middle of an exam; returns (teacher, student, exam id, session id)
def exam_in_progress():
    teacher, student, exam_id = assigned_student()
    return teacher, student, exam_id, start(student, exam_id).json()["session_id"]


def send_flags(student, session_id, count):
    for _ in range(count):
        assert send_flag(student, session_id).status_code == 201


def alert_counts():
    with SessionLocal() as db:
        return [alert.flag_count for alert in db.query(Alert).order_by(Alert.id)]


# pretends everything so far happened this long ago
def age_flags_and_alerts(age):
    with SessionLocal() as db:
        for flag in db.query(GazeFlag):
            flag.received_at -= age
        for alert in db.query(Alert):
            alert.created_at -= age
        db.commit()


@pytest.mark.parametrize("flags, expected", [(2, []), (3, [3]), (5, [3]), (6, [3, 3])])
def test_alert_is_raised_for_every_three_flags(flags, expected):
    _, student, _, session_id = exam_in_progress()
    send_flags(student, session_id, flags)
    assert alert_counts() == expected


def test_old_flags_do_not_count_toward_an_alert():
    _, student, _, session_id = exam_in_progress()
    send_flags(student, session_id, 2)
    age_flags_and_alerts(timedelta(minutes=6))

    send_flags(student, session_id, 1)
    assert alert_counts() == []


def test_browser_time_cannot_prevent_an_alert():
    _, student, _, session_id = exam_in_progress()

    # claims the flags are hours apart
    for hour in range(3):
        flag = {**FLAG, "exam_session_id": session_id, "flagged_at": f"2020-01-01T0{hour}:00:00Z"}
        assert client.post("/gaze/flag", json=flag, headers=student).status_code == 201

    assert alert_counts() == [3]


def test_rejected_flags_do_not_raise_alerts():
    _, student, exam_id, session_id = exam_in_progress()
    send_flags(student, session_id, 2)
    submit(student, exam_id, [1, 0])

    assert send_flag(student, session_id).status_code == 409
    assert alert_counts() == []


def test_review_shows_which_attempts_are_flagged():
    teacher, student, exam_id, session_id = exam_in_progress()
    send_flags(student, session_id, 2)
    assert get_results(teacher, exam_id).json()[0]["alert_count"] == 0

    send_flags(student, session_id, 1)
    assert get_results(teacher, exam_id).json()[0]["alert_count"] == 1
    assert [alert["flag_count"] for alert in get_detail(teacher, exam_id).json()["alerts"]] == [3]


def get_alerts(headers, exam_id):
    return client.get(f"/exams/{exam_id}/alerts", headers=headers)


def test_teacher_can_list_an_exams_alerts():
    teacher, student, exam_id, session_id = exam_in_progress()
    assert get_alerts(teacher, exam_id).json() == []

    send_flags(student, session_id, 3)
    alert = get_alerts(teacher, exam_id).json()[0]
    assert (alert["student_id"], alert["username"]) == (2, OTHER_USER["username"])
    assert (alert["exam_session_id"], alert["flag_count"]) == (session_id, 3)

    # alerts from this exam don't show up under another one
    other_exam = client.post("/exams", json=open_exam(), headers=teacher).json()["id"]
    assert get_alerts(teacher, other_exam).json() == []


def test_alerts_are_only_for_the_exams_teacher():
    _, student, exam_id = assigned_student()
    assert get_alerts(student, exam_id).status_code == 403
    assert get_alerts(another_teacher(), exam_id).status_code == 404


@pytest.fixture
def fast_polling(monkeypatch):
    monkeypatch.setattr(review, "ALERT_POLL_SECONDS", 0.05)


def live_url(exam_id):
    return f"/exams/{exam_id}/alerts/live"


def token_message(headers):
    return {"token": headers["Authorization"].removeprefix("Bearer ")}


def assert_closed(websocket):
    with pytest.raises(WebSocketDisconnect) as closed:
        websocket.receive_json()
    assert closed.value.code == 1008


def test_live_alerts_send_existing_then_new_without_repeats(fast_polling):
    teacher, student, exam_id, session_id = exam_in_progress()
    send_flags(student, session_id, 3)

    with client.websocket_connect(live_url(exam_id)) as websocket:
        websocket.send_json(token_message(teacher))
        assert websocket.receive_json()["id"] == 1

        send_flags(student, session_id, 3)
        alert = websocket.receive_json()
        assert (alert["id"], alert["username"]) == (2, OTHER_USER["username"])


@pytest.mark.parametrize("who", ["student", "another teacher"])
def test_live_alerts_reject_the_wrong_account(who):
    _, student, exam_id = assigned_student()
    headers = student if who == "student" else another_teacher()

    with client.websocket_connect(live_url(exam_id)) as websocket:
        websocket.send_json(token_message(headers))
        assert_closed(websocket)


@pytest.mark.parametrize("message", ['{"token": "nonsense"}', '{"token": 5}', "{}", "[]", "not json"])
def test_live_alerts_reject_a_bad_first_message(message):
    _, _, exam_id = assigned_student()

    with client.websocket_connect(live_url(exam_id)) as websocket:
        websocket.send_text(message)
        assert_closed(websocket)


def test_live_alerts_close_if_no_token_is_sent(monkeypatch):
    monkeypatch.setattr(review, "LOGIN_TIMEOUT_SECONDS", 0.05)

    with client.websocket_connect(live_url(1)) as websocket:
        assert_closed(websocket)


def test_live_alerts_close_when_access_is_removed(fast_polling):
    teacher, student, exam_id, session_id = exam_in_progress()
    send_flags(student, session_id, 3)

    with client.websocket_connect(live_url(exam_id)) as websocket:
        websocket.send_json(token_message(teacher))
        websocket.receive_json()

        with SessionLocal() as db:
            db.get(User, 1).role = "student"
            db.commit()

        assert_closed(websocket)


def test_session_recording(monkeypatch, tmp_path):
    import recordings
    from auth import create_access_token
    from models import Exam, SessionRecording

    monkeypatch.setattr(recordings, "RECORDINGS_DIR", tmp_path)

    with SessionLocal() as db:
        teacher = User(
            username="testteacher",
            email="teacher@example.com",
            password_hash="unused",
            role="teacher",
            is_verified=True,
        )

        student = User(
            username="teststudent",
            email="student@example.com",
            password_hash="unused",
            role="student",
            is_verified=True,
        )

        other_teacher = User(
            username="otherteacher",
            email="other@example.com",
            password_hash="unused",
            role="teacher",
            is_verified=True,
        )

        db.add_all([teacher, student, other_teacher])
        db.flush()

        now = datetime.now(timezone.utc)

        exam = Exam(
            teacher_id=teacher.id,
            title="Test Exam",
            starts_at=now - timedelta(hours=1),
            ends_at=now + timedelta(hours=1),
        )

        db.add(exam)
        db.flush()

        session = ExamSession(
            exam_id=exam.id,
            student_id=student.id,
            started_at=now,
        )

        db.add(session)
        db.flush()

        session_id = session.id

        student_headers = {
            "Authorization": f"Bearer {create_access_token(student.id)}"
        }

        teacher_headers = {
            "Authorization": f"Bearer {create_access_token(teacher.id)}"
        }

        other_headers = {
            "Authorization": f"Bearer {create_access_token(other_teacher.id)}"
        }

        db.commit()

    url = f"/sessions/{session_id}/recording"

    video = b"synthetic recording test data"

    response = client.post(
        url,
        headers=student_headers,
        files={"file": ("test.webm", video, "video/webm")},
    )

    assert response.status_code == 201, response.text

    with SessionLocal() as db:
        recording = db.query(SessionRecording).filter_by(
            exam_session_id=session_id
        ).one()

        assert recording.file_size == len(video)
        assert (tmp_path / recording.file_path).exists()

    response = client.get(url, headers=teacher_headers)

    assert response.status_code == 200
    assert response.content == video

    assert client.get(url).status_code == 401

    assert client.get(
        url, headers=student_headers
    ).status_code == 403

    assert client.get(
        url, headers=other_headers
    ).status_code == 404

    response = client.post(
        url,
        headers=student_headers,
        files={"file": ("test.webm", video, "video/webm")},
    )

    assert response.status_code == 409