# CAMPUSPULSE AI

**One Campus. One Platform. One Intelligent Assistant.**

CAMPUSPULSE AI is a full-stack, responsive campus management web application designed for engineering colleges. It connects **Students**, **Faculty**, and **Administrators** inside a single dark-themed SaaS workspace powered by **PostgreSQL**, **Google Sign-In**, and **CAMPUSGPT** (a document-grounded AI assistant using the Gemini API with Retrieval-Augmented Generation).

## Key Features

- **Public Landing Page**: Clear product overview, role highlights, CAMPUSGPT introduction, RAG workflow explanation, and security summary.
- **Verified Authentication & Role Access**: Google Sign-In verified server-side. Users never choose their own Admin role; faculty privileges require Admin approval through the Faculty Approvals queue.
- **Three Role-Based Dashboards**:
  - **Student**: Timetable, Announcements, Assignments + file submission, Academic Resources, CAMPUSGPT, Report an Issue, Notifications.
  - **Faculty**: Announcements publisher, PDF/Note upload & automatic RAG chunk indexing, Assignment creation, Student Submission grading, Issue review, CAMPUSGPT.
  - **Admin**: User & role management, Faculty Approvals, Departments CRUD, Announcements, Assignments, Resources, Issue resolution, Activity audit log.
- **CAMPUSGPT (AI Campus Assistant with RAG)**:
  - Conversation history with create, open, copy response, and delete actions.
  - Grounded in live PostgreSQL records (timetable, announcements, assignments) and indexed text chunks from approved uploaded PDFs/notes.
  - Filter chat answers to a single uploaded document and view referenced document titles & page numbers.
- **Campus Issue Reporting**: Full workflow (`Submitted → Under Review → In Progress → Resolved`) with optional file attachments and admin response notes.
- **Notifications & Live Sync**: Automatic notifications for announcements, assignments, grades, uploaded resources, faculty approvals, and issue updates.

## Technology Stack

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, React Router, Lucide React icons.
- **Backend**: Node.js + Express (`server.ts`) running through `tsx`.
- **Database**: PostgreSQL (hosted Cloud SQL Developer Edition) with Drizzle ORM (`src/db/schema.ts`).
- **Authentication**: Firebase Authentication (Google Sign-In) with server-side `firebase-admin` token verification.
- **AI**: Server-side `@google/genai` SDK calling `gemini-helium` via `ai.interactions.create`.
- **Document Indexing (RAG)**: `unpdf` page-by-page PDF extraction with overlapping text chunk storage in PostgreSQL.

## Folder Structure

```text
server.ts                     # Express API backend, uploads, RAG retrieval, Vite dev middleware
src/
  assets/images/              # Custom campus architectural visuals
  components/ui/              # Reusable Modal, ConfirmDialog, Skeleton, EmptyState, FormattedText
  contexts/                   # AuthContext and ToastContext
  db/
    schema.ts                 # 15-table PostgreSQL relational schema (Drizzle ORM)
    index.ts                  # Lazy pg.Pool connection helper
    drizzle.config.ts         # Drizzle Kit config for schema push
  layouts/
    DashboardLayout.tsx       # Responsive sidebar + contextual top bar
  lib/
    firebase.ts               # Client Firebase Auth + authFetch helper
    firebase-admin.ts         # Server Firebase ID token verifier
  middleware/
    auth.ts                   # requireAuth & requireRole server guards
  pages/                      # Landing, Login, Overview, Profile, Timetable, Announcements,
                              # Assignments, Submissions, Resources, CAMPUSGPT, Issues,
                              # Notifications, Admin pages
  server/
    gemini.ts                 # Server-side Gemini Interactions API wrapper
    rag.ts                    # Safe file storage, PDF chunking, relevance ranking
    seed.ts                   # Idempotent demonstration campus data loader
  types/                      # Shared TypeScript interfaces
  utils/                      # Date, file size, and status helpers
supabase/migrations/
  001_initial_schema.sql      # Reference PostgreSQL SQL schema for Supabase/self-hosting
```

## Environment Variables

Copy `.env.example` to `.env` for local self-hosting (never commit real secrets):

- `GEMINI_API_KEY`: Required server-side for CAMPUSGPT replies.
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`: PostgreSQL connection parameters.
- `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Used only by `drizzle-kit` when pushing schema changes.
- `ADMIN_EMAIL` *(optional)*: Specific verified email that should automatically receive the `ADMIN` role. If omitted, the very first user to sign in is assigned `ADMIN`.

## Commands

```bash
npm install        # Install dependencies
npm run dev        # Start full-stack server on port 3000
npm run lint       # Type-check with TypeScript
npm run build      # Build frontend bundle into dist/
npm run start      # Run production server
```

## Security Highlights

- Gemini API keys and database credentials are read exclusively on the server (`process.env`).
- All protected `/api/*` endpoints verify short-lived Firebase ID tokens via `firebase-admin`.
- File uploads check MIME type/extension and size limits (12 MB), use random UUID filenames, and verify resolved paths stay inside `uploads/` before serving downloads.
- CAMPUSGPT output is rendered with safe React JSX bindings (no raw HTML injection).

## Note on Demonstration Data

When the database starts empty, `src/server/seed.ts` automatically creates starter demonstration departments (`CSE-AI`, `CSE`, `ECE`, `MECH`), sample Semester 1 courses, a weekly timetable, sample announcements, assignments, and two indexed handbook/notes documents clearly marked `(Demo)` so you can test CAMPUSGPT immediately.
