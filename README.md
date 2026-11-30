# CheatPeeper

A lightweight auto-proctoring platform that uses gaze tracking to detect off-screen attention during online exams. Designed to be a more fair alternative to traditional proctoring tools. No room scans and no facial recognition are needed. Just eye gaze data is collected for instructor review.

## How It Works

- **Students** take exams in the browser while a gaze monitor (powered by [MediaPipe](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)) tracks whether their eyes stay on screen.
- **Gaze flags** are recorded and sent to the backend whenever the student looks away for a notable duration.
- **Teachers** can review flagged sessions and decide how to act on them.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Gaze Tracking | MediaPipe Tasks Vision |
| Backend | FastAPI, SQLAlchemy |
| Database | PostgreSQL |
| Auth | JWT + email verification |

## Project Structure

```
CheatPeeper/
├── backend/        # FastAPI app (auth, exams, gaze flags, review)
├── frontend/       # React app (student exam view, teacher dashboard)
└── requirements.txt
```

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- PostgreSQL

### Backend

```bash
cd backend
pip install -r ../requirements.txt

cp ../.env.example .env
# Fill in DATABASE_URL, JWT_SECRET_KEY, and optionally SMTP settings

python create_tables.py
uvicorn main:app --reload
```

> To create a teacher account, run `python make_teacher.py` after the server is up.

### Frontend

```bash
cd frontend
npm install

cp .env.example .env
# Set VITE_API_URL to your backend address (default: http://localhost:8000)

npm run dev
```

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET_KEY` | Secret for signing tokens (generate with `python -c "import secrets; print(secrets.token_hex(32))"`) |
| `JWT_ALGORITHM` | Default: `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Default: `30` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins |
| `SMTP_HOST` | SMTP server for verification emails (leave blank to print codes to console) |
| `SMTP_PORT` | Default: `587` |
| `SMTP_USER` | SMTP username |
| `SMTP_PASSWORD` | SMTP password |
| `SMTP_FROM` | Sender email address |

### Frontend (`frontend/.env`)

| Variable | Description |
|----------|-------------|
| `VITE_API_URL` | Backend API base URL |

## Running Tests

```bash
# Backend
pytest backend/

# Frontend
cd frontend && npm test
```

## License

[Apache 2.0](LICENSE)
