# LifeHub Ethiopia

Super-app platform: **EduSmart**, **LocalTrade**, **MediReach**, and **Community** — offline-friendly web client (PWA) and **Flask** + **SQLAlchemy** API.

## Repository layout

| Path | Description |
|------|-------------|
| `docs/LIFEHUB_ETHIOPIA_BLUEPRINT.md` | Product, UX, and architecture blueprint |
| `backend/` | REST API under `/api/v1`, SQLite by default, serves the web UI |
| `frontend/` | Static PWA (HTML/CSS/JS), no Node build step |

## Quick start (Python 3.10+ recommended; 3.14 works with this stack)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
py -m app.main
```

Open **http://127.0.0.1:8000/** for the UI. JSON API: **http://127.0.0.1:8000/api/v1/health**

### Demo login

After first run, seed data includes **+251900000000** / **demo1234**

## Environment

| Variable | Purpose |
|----------|---------|
| `SECRET_KEY` | JWT signing (required in production) |
| `DATABASE_URL` | e.g. `postgresql+psycopg://...` (default: SQLite `backend/lifehub.db`) |
| `CORS_ORIGINS` | Comma-separated origins, or `*` |

## API overview

- `GET /api/v1/health`
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`
- `GET /api/v1/edusmart/lessons`, quizzes, `POST .../quizzes/<id>/submit`
- `GET`/`POST /api/v1/localtrade/listings`, `GET /api/v1/localtrade/gigs`
- `GET /api/v1/medireach/tips`, `POST /medireach/consults`, `POST /medireach/symptom-check`
- Community: threads, posts, chat, `POST /api/v1/sync/push`

## Production

- Use **PostgreSQL**, HTTPS, and integrate **mobile money** webhooks.
- Native **Flutter** / **React Native** clients can use the same API; this repo ships a browser PWA for fast iteration.
