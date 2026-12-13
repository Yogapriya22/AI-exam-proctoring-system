# ProctorAI – AI Powered Intelligent Exam Proctoring System

Full-stack implementation of the mini-project report.

| Layer | Tech |
|---|---|
| Frontend | React.js (Vite), JavaScript ES6, HTML5/CSS3, `getUserMedia` webcam API |
| Backend | Python, Django, Django REST Framework (token auth, role-based access) |
| Database | MySQL (SQLite switch available for a zero-setup demo) |
| AI / CV | OpenCV, face_recognition, MediaPipe FaceMesh, YOLOv8 (Ultralytics), NumPy |
| Real-time | Webcam frame → Base64 → REST API → AI → alerts (frames analysed every 3 s) |

## Features
- Registration/login for **students and teachers** (hashed passwords, unique email, role-based dashboards)
- Student registration **captures a face photo** → 128-d encoding stored
- Teacher: create / edit / delete MCQ exams, draft or publish, schedule start/end, duration, **assign students**, dashboard stats
- Student: sees only assigned + published exams, can start **only inside the time window**
- **Face verification** before the exam, and re-checked on every frame (impersonation → `face_mismatch`)
- Live AI monitoring: no face, multiple faces, looking away (head pose + iris), phone / book / extra person (YOLOv8)
- Browser monitoring: tab switch, window focus loss, camera turned off, copy/paste/right-click blocked
- Violation logging with timestamp, severity, description and **screenshot evidence**
- False-positive control: **streak thresholds** (must persist over consecutive frames) + **cooldown** (20 s) per violation type
- Auto-save answers, server-side timer, **auto-submit** on timeout, **instant auto-evaluation**
- Teacher reports: *Exam Results* tab and *Proctoring Report* tab (violation breakdown, face verified, evidence screenshots)

## 1. Backend setup

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate      Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
pip install face_recognition==1.3.0 --no-deps     # uses the prebuilt dlib-bin from requirements
```
Python 3.10 – 3.12 recommended (MediaPipe 0.10.14 pins this range).

**Database – choose one**

*A) MySQL (as in the report)*
```sql
CREATE DATABASE proctorai CHARACTER SET utf8mb4;
```
```bash
cp .env.example .env      # then edit DB_USER / DB_PASSWORD
```
*B) SQLite (no database server needed)*
```bash
cp .env.sqlite-demo .env
```

```bash
python manage.py migrate
python manage.py createsuperuser      # optional, for /admin
python manage.py runserver            # http://127.0.0.1:8000
```
The first AI request downloads the YOLOv8-nano weights (`yolov8n.pt`, ~6 MB) – internet needed once.
Check what loaded: <http://127.0.0.1:8000/api/ai-status/>

## 2. Frontend setup (new terminal)

```bash
cd frontend
npm install
npm run dev                           # http://localhost:5173
```
Vite proxies `/api` and `/media` to Django, so no CORS/URL config is needed.

## 3. Try it
1. Open <http://localhost:5173/register> → create a **Teacher**.
2. Register a **Student** (allow camera, capture face).
3. Teacher: *Create exam* → set a start time in the past and end time in the future, status **Published** → assign the student.
4. Student: dashboard → *Start exam* → face verification → take the exam. Look away, show a phone, or switch tabs to see alerts.
5. Teacher: *Reports* → results + proctoring report + screenshot evidence.

> Camera access needs `localhost` or HTTPS. Use `localhost`, not a LAN IP, unless you add HTTPS.

## Project layout
```
backend/
  proctor_project/   settings, urls
  accounts/          User model (role, roll no, face encoding), auth APIs
  exams/             Exam, Question, teacher CRUD, assignment, dashboard
  proctoring/        Attempt, Answer, Violation, ai.py (CV pipeline), student flow, reports
frontend/src/
  pages/             Login, Register, Student/Teacher dashboards, CreateExam,
                     AssignStudents, TakeExam (monitoring), Reports
  components/        Navbar, Webcam
```

## Key API endpoints
`POST /api/auth/register|login/` · `GET /api/auth/me/` · `GET/POST /api/exams/` · `POST /api/exams/<id>/assign/`
`GET /api/student/exams/` · `POST /api/exams/<id>/start/` · `POST /api/attempts/<id>/analyze/` (frame) ·
`POST /api/attempts/<id>/violation/` · `POST /api/attempts/<id>/submit/` ·
`GET /api/exams/<id>/results/` · `GET /api/exams/<id>/proctoring-report/`

## Tuning (backend/proctor_project/settings.py, proctoring/ai.py)
`FACE_TOLERANCE`, `VIOLATION_COOLDOWN_SECONDS`, `VIOLATION_STREAK`; gaze thresholds in `ai.looking_away()`;
YOLO confidence in `ai.detect_objects()`; frame interval `FRAME_INTERVAL_MS` in `TakeExam.jsx`.

## Troubleshooting
- **face_recognition import error** – `pip install setuptools<81 face_recognition_models`; the app still runs (Haar fallback, no identity check) unless `PROCTOR_STRICT=True`.
- **MySQL access denied** – fix `DB_USER/DB_PASSWORD` in `backend/.env` or use SQLite.
- **Camera blocked** – allow permission in the browser address bar and reload.
