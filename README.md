# EduMate AI — AI-Powered Teacher Lesson & Assignment Assistant

**EduMate AI** is a full-stack educational SaaS platform that helps teachers generate structured, difficulty-tiered lessons with Google Gemini, distribute them via unique joining codes, administer backend-graded quizzes and written assignments, and analyze student performance with automated weak-topic detection.

---

## Key Features

### Teacher Workspace (Role: `teacher`)
- **Authentication & Isolation:** Bcrypt password hashing + HS256 JWT role-based access; teachers manage only their own subjects, lessons, assignments, and analytics.
- **AI Lesson Studio (`/lessons/generate`):** Generate structured lessons using Google Gemini (`google-genai`) with:
  - Simple Summary, Detailed Explanation, Important Definitions, Key Points, Real-World Examples, Learning Objectives, and Assessment Questions.
  - Three difficulty tiers (**Easy**, **Intermediate**, **Hard**), each with level-tailored explanations, practice questions, and **5 validated MCQs** (4 options, 1 correct answer, explanation).
  - Review and edit every section before saving to PostgreSQL.
- **Teacher Dashboard (`/teacher/dashboard`):**
  - Manage Subjects (`GET/POST /api/v1/subjects`) and Saved Lessons.
  - Automatic unique CSPRNG 8-character joining code per lesson with **Copy Code**, **Regenerate Code**, **Enable/Disable Access**, and **View Joined Students** with live completion percentages.
- **Quizzes, Assignments & Grading (`/teacher/assessments`):**
  - Inspect all generated Easy/Intermediate/Hard quizzes and student quiz attempts.
  - Create written assignments with instructions, total marks, and deadlines; view student submissions and enter marks + feedback.
- **Performance Analytics (`/teacher/analytics` & `/teacher/analytics/students/:email`):**
  - Real-time KPIs (enrolled students, quiz attempts, class average, highest/lowest score, assignment completion %), animated SVG gauges & bar charts, filterable by **Subject**, **Lesson**, **Student**, and **Date Range**.
  - **Weak-Topic Detection** from actual quiz answers (`Needs More Explanation` vs `Needs Additional Practice`) highlighting most-missed questions.
  - Individual student performance table and dedicated per-student detail pages.

### Student Workspace (Role: `student`)
- **Authentication & Enrollment Isolation:** Students register/login with JWT and can access only lessons they joined using active teacher codes.
- **Student Dashboard (`/student/dashboard`) & Join Lesson (`/student/join`):**
  - Join lessons using an 8-character joining code validated through FastAPI.
  - Browse **My Subjects**, **My Lessons**, lesson summaries, definitions, key points, detailed explanations, and completion progress tracking.
  - Switch interactively between **Easy Mode**, **Intermediate Mode**, and **Hard Mode**.
- **Secure Animated Quiz Player & Written Assignments:**
  - Single-question animated quiz view with 4 options, Previous/Next buttons, and numbered question navigation.
  - Correct answers and explanations are stripped from backend responses prior to submission; scores are calculated strictly on the backend and saved in `quiz_attempts`.
  - Submit written assignments and view teacher-awarded marks & feedback.

---

## Tech Stack & Architecture

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Framer Motion, Lucide React
- **Backend:** Python 3.11+ (tested on 3.13), FastAPI, Uvicorn, Pydantic Settings, SQLAlchemy 2, `psycopg[binary]`, PyJWT, `bcrypt`, `google-genai`
- **Database:** PostgreSQL (12 relational tables):
  1. `teachers` (`Teacher`)
  2. `students` (`Student`)
  3. `subjects` (`Subject`)
  4. `lessons` (`Lesson`)
  5. `generated_lesson_contents` (`GeneratedLessonContentRecord`)
  6. `difficulty_levels` (`DifficultyLevel`)
  7. `quiz_questions` (`QuizQuestion`)
  8. `quiz_attempts` (`QuizAttempt`)
  9. `assignments` (`Assignment`)
  10. `assignment_submissions` (`AssignmentSubmission`)
  11. `lesson_access_codes` (`LessonAccessCode`)
  12. `student_enrollments` (`StudentEnrollment`)

---

## Prerequisites

- **Python** 3.11+
- **Node.js** 20+ and **npm**
- **PostgreSQL** 15+ (local or hosted instance)
- **Google Gemini API Key** (from Google AI Studio)

---

## Installation & Setup

### 1. Database Setup (PostgreSQL)

Create a PostgreSQL database (for example `edumate_ai`):

```sql
CREATE DATABASE edumate_ai;
```

Tables are automatically created via SQLAlchemy (`Base.metadata.create_all`) on first database request.

### 2. Backend Setup (`backend/`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env
```

*(On macOS/Linux, use `python3 -m venv .venv` and `.venv/bin/pip install -r requirements.txt`.)*

Edit `backend/.env` and set your credentials:

```env
APP_NAME=EduMate AI
ENVIRONMENT=development
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173

DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/edumate_ai
JWT_SECRET_KEY=replace-with-a-long-random-secret-key
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=720

GEMINI_API_KEY_1=your_first_gemini_api_key
GEMINI_API_KEY_2=your_second_gemini_api_key
GEMINI_API_KEY_3=your_third_gemini_api_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_MAX_RETRIES_PER_KEY=2
GEMINI_BACKOFF_BASE_SECONDS=0.5
```

Start the FastAPI backend:

```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

- Health check: `http://127.0.0.1:8000/api/v1/health`
- Swagger API Docs: `http://127.0.0.1:8000/docs`

### 3. Frontend Setup (`frontend/`)

Open a second terminal:

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

- Frontend App URL: `http://127.0.0.1:5173`

---

## Testing & Verification

Run the backend unit & integration test suite (`pytest`):

```powershell
cd backend
.\.venv\Scripts\pytest.exe -v
```

Run TypeScript type-checking and Vite production build:

```powershell
cd frontend
npm run build
```

---

## Hackathon Demo Walkthrough

1. **Teacher Onboarding:** Visit `http://127.0.0.1:5173/login/teacher`, switch to **Create Account**, and register a teacher profile.
2. **Generate Lesson with Gemini:** Open **AI Lesson Studio** from the animated sidebar, enter Grade/Semester, Subject, Topic, Subtopics, and Learning Objectives, click **Generate Lesson**, review/edit across all 5 tabs (`Summary`, `Explanation`, `Easy`, `Intermediate`, `Hard`), and click **Save Lesson**.
3. **Share Access Code:** Copy the generated 8-character joining code shown on the save banner or in **Dashboard** (`/teacher/dashboard`).
4. **Create Written Assignment:** Go to **Quizzes & Grading** (`/teacher/assessments`) to view the generated quizzes and create a written assignment with marks & deadline.
5. **Student Experience:** Open an incognito window, register at `/login/student`, join the lesson using the access code, study across Easy/Intermediate/Hard modes, complete a single-question animated quiz (graded strictly on the backend), and submit the written assignment.
6. **Grade & Analyze:** Back in the Teacher Portal, enter marks in **Quizzes & Grading** and open **Analytics** (`/teacher/analytics`) to inspect real-time KPIs, charts, weak-topic detection, and individual student drill-downs.
