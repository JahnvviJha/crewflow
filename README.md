# CrewFlow

**Employee & Task Management Platform** — a full-stack MERN application built with React, Express, and MongoDB for organizing employees, departments, and day-to-day task delivery with role-based access control.

## Live Demo

- **Web App:** https://crewflow-five.vercel.app/
- **API Docs (Swagger UI):** https://crewflow-api.onrender.com/api/docs/

> **Live Read-Only Demo & Free-Tier Notes:** CrewFlow has no public registration and publishes no real administrator or employee passwords. Visitors can click **Admin Demo** or **Employee Demo** directly on the sign-in page without credentials or registration to explore fictional sample data via short-lived (`30m`), access-only HTTP-only cookie sessions (**no refresh tokens**). All write operations are blocked server-side (`403`), private non-demo administrator accounts are hidden from demo responses, and `DEMO_MODE_ENABLED=false` acts as an instant kill switch. Hosted on free tiers (**Vercel Hobby**, **Render Free**, **MongoDB Atlas M0**), so the first request after ~15 minutes of inactivity may take 30–60 seconds to wake (or briefly return a transient `502` while Render restarts). Avatar uploads are intentionally disabled on the public deployment (returning `503` with initials fallback).

---

## Problem It Solves

Small teams often track staff directories, department ownership, and task progress across disconnected spreadsheets and chat threads. CrewFlow brings those workflows into one structured workspace where:

- **Administrators** onboard employees (no public registration), organize departments and managers, assign and reassign tasks, spot overdue work or tasks left on inactive staff, and review live metrics.
- **Employees** focus strictly on their own assigned work, move tasks across a Kanban board or list view, collaborate through task comments, inspect server-generated activity history, and manage their own profile and theme preferences.

---

## Key Features

### Administrator Capabilities
- Live workspace overview with headcount, department count, task status/priority distributions, completion rate, overdue tasks, upcoming deadlines, and inactive-assignee alerts.
- Employee onboarding with initial temporary password (`mustChangePassword: true`), search, filtering, pagination, department reassignment, role/status updates, and safe deactivation/reactivation (no hard deletion).
- Department creation, editing, manager assignment (validated as an active member of that department), live member counts, and guarded deletion (`409` while any employee references the department).
- Full task CRUD, reassignment, inactive-assignee tracking, server-side search/filter/sort/pagination, and Kanban board view capped at 100 tasks per column with clear truncation notice.

### Employee Capabilities
- Personal dashboard and **My Tasks** workspace scoped strictly to currently assigned tasks on the backend.
- Status updates across **To Do**, **In Progress**, and **Completed** via list selector, HTML5 drag-and-drop Kanban cards, or keyboard/mobile arrow controls.
- Task comments (create and authorized delete) and read-only server-generated activity history.
- Read-only view of own department info inside **Profile**, self-profile editing (`name` and `bio` allowlisted), optional ImageKit avatar upload (with initials fallback), light/dark theme toggle, and voluntary password change.

### Engineering Highlights
- **HTTP-only cookie authentication** with short-lived access JWTs, SHA-256 hashed refresh tokens, atomic single-session rotation (`findOneAndUpdate`), and `tokenVersion` revocation on deactivation.
- **Backend-enforced RBAC & ownership checks** plus mandatory first-login password change middleware (`requirePasswordChanged`).
- **CSRF / Origin protection** validating `Origin`/`Referer` headers on cookie-authenticated mutating requests.
- **Concurrent-safe optimistic UI updates** on Kanban status changes with per-task rollback so a failed request reverts only that card without overwriting simultaneous moves of other tasks.
- **Single-flight token refresh interceptor** coordinating concurrent `401` responses into one `POST /api/auth/refresh` request while guarding against infinite loops and mid-refresh logouts.
- **Read-only public demo mode (feature-flagged):** `POST /api/auth/demo-login` (when `DEMO_MODE_ENABLED=true`) issues short-lived (`30m`) access-only JWT cookies (`typ: "demo_access"`, `demo: true`, no refresh token, zero DB writes on login) for dedicated `isDemo: true` accounts. `requireWritableSession` blocks every non-safe HTTP method (`403`), shared visibility filters redact private non-demo admins across all demo read paths, and disabling `DEMO_MODE_ENABLED` immediately invalidates active demo sessions.
- **Route-level code splitting** using `React.lazy` and `Suspense` (initial JS bundle reduced from `625.02 kB` to `469.91 kB` raw — **24.8% smaller** — and `192.58 kB` to `153.60 kB` gzip — **20.2% smaller**, based on comparable local Vite builds).
- **Automated backend testing & OpenAPI docs:** **63 passing backend tests** (`node:test` + Supertest, `11` suites on an isolated test database) and **32 documented OpenAPI 3.0.3 operations** served with Swagger UI at `/api/docs`.

---

## Screenshots

| Admin Dashboard (Light) | Admin Dashboard (Dark) |
| --- | --- |
| ![Admin Dashboard Light](docs/screenshots/admin-dashboard-light.png) | ![Admin Dashboard Dark](docs/screenshots/admin-dashboard-dark.png) |

| Kanban Board (Light) | Kanban Board (Dark) |
| --- | --- |
| ![Kanban Board Light](docs/screenshots/kanban-light.png) | ![Kanban Board Dark](docs/screenshots/kanban-dark.png) |

| Task Details & Comments | Employee Dashboard |
| --- | --- |
| ![Task Details and Comments](docs/screenshots/task-details-comments.png) | ![Employee Dashboard](docs/screenshots/employee-dashboard.png) |

| Mobile Tasks (Collapsible Filters) |
| --- |
| <img src="docs/screenshots/mobile-tasks.png" alt="Mobile Tasks" width="320" /> |

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, JavaScript, Vite 7, Tailwind CSS v4, React Router v7, Redux Toolkit, TanStack Query v5, Axios, React Hook Form, Lucide React |
| Backend | Node.js (>= 22), Express 5, Mongoose 9, MongoDB, bcrypt, jsonwebtoken, cookie-parser, cors, helmet, express-rate-limit, dotenv, multer, `@imagekit/nodejs`, swagger-ui-express, yaml |
| Testing & Tooling | `node:test`, Supertest, ESLint 9 |

---

## Architecture

```mermaid
flowchart LR
  Browser["React 19 SPA (Vite + Redux Toolkit + TanStack Query)"]
  API["Express 5 API (Helmet, CORS, Origin Guard, Rate Limit)"]
  Auth["Auth / RBAC Middleware (JWT Cookies + tokenVersion)"]
  Services["Service Layer (Validation + Business Rules)"]
  DB[("MongoDB (Mongoose Models)")]
  IK["ImageKit (Optional Avatar Storage)"]

  Browser -- "Axios (withCredentials: true)" --> API
  API --> Auth --> Services
  Services --> DB
  Services -. "Lazy SDK init" .-> IK
```

### Production Deployment Architecture

- **Frontend (Vercel Hobby):** Serves the static Vite bundle (`frontend/dist`) and rewrites `/api/:path*` to Render via `frontend/vercel.json` (`VITE_API_URL=/api`), keeping HTTP-only `Secure; SameSite=Lax` authentication cookies **first-party** across browsers.
- **Backend (Render Free Web Service):** Runs `backend/` (`NODE_ENV=production`, `trust proxy: 1` for single-hop client IP rate limiting) and serves interactive Swagger UI at `/api/docs/`.
- **Database (MongoDB Atlas M0):** Hosts the dedicated `crewflow_demo` database accessed via a restricted `readWrite` database user.
- **Avatar Storage (ImageKit):** Live upload, replacement, and old-file deletion are verified locally; `IMAGEKIT_PRIVATE_KEY` is intentionally omitted on the public demo deployment to prevent storage abuse.

### Repository Structure

```text
CrewFlow/
├── backend/
│   ├── docs/openapi.yaml       # OpenAPI 3.0.3 API specification
│   ├── src/
│   │   ├── config/             # Environment, MongoDB, ImageKit, Swagger setup
│   │   ├── controllers/        # HTTP request/response handlers
│   │   ├── middlewares/        # Auth, role, origin/CSRF, rate limit, upload, error handling
│   │   ├── models/             # Employee, Department, Task, TaskComment, TaskActivity
│   │   ├── routes/             # Express route registration
│   │   ├── scripts/seed.js     # Idempotent development seed script
│   │   ├── services/           # Business logic and database operations
│   │   ├── utils/              # ApiError, ApiResponse, cookies, tokens, validation helpers
│   │   └── validators/         # Plain JavaScript request validators
│   ├── tests/                  # Automated API tests (node:test + Supertest)
│   └── server.js               # Entry point (DB connect, listen, graceful shutdown)
├── frontend/
│   ├── src/
│   │   ├── api/axiosClient.js  # Axios instance + single-flight refresh interceptor
│   │   ├── app/                # Router (lazy routes), store, query client, navigation
│   │   ├── assets/             # CrewFlow SVG logo
│   │   ├── components/         # Shared UI primitives and brand components
│   │   ├── features/           # auth, dashboard, departments, employees, tasks, profile, settings
│   │   ├── hooks/              # Debounce, theme sync, toast context
│   │   ├── layouts/            # AuthLayout and responsive DashboardLayout
│   │   ├── pages/              # Unauthorized and NotFound pages
│   │   ├── state/              # Theme preference slice
│   │   └── utils/              # Constants, formatters, validation rules
└── docs/screenshots/           # Selected screenshots referenced in this README
```

---

## Database Models

- **Employee**: `name`, `email` (unique), `password` (bcrypt hash, `select: false`), `role` (`admin` | `employee`), `jobTitle`, `bio`, `avatar`, `avatarFileId` (`select: false`), `department` (ref `Department`), `status` (`active` | `inactive`), `mustChangePassword`, `passwordChangedAt`, `tokenVersion`, `refreshTokenHash` (`select: false`), `joiningDate`.
- **Department**: `name` (unique), `description`, `manager` (ref `Employee`). Membership is derived from `Employee.department` as the single source of truth.
- **Task**: `title`, `description`, `status` (`todo` | `in-progress` | `completed`), `priority` (`low` | `medium` | `high`), `assignedTo` (ref `Employee`), `createdBy` (ref `Employee`), `dueDate`, `completedAt`. Department is derived from the assignee's current department.
- **TaskComment**: `task` (ref `Task`), `author` (ref `Employee`), `body`.
- **TaskActivity**: `task` (ref `Task`), `actor` (ref `Employee`), `action`, `field`, `fromValue`, `toValue`, `createdAt`.

---

## Authentication & Authorization Approach

- No public signup endpoint exists; accounts are provisioned by administrators with a temporary password.
- Access (`15m` default) and refresh (`7d` default) JWTs are issued exclusively as HTTP-only cookies and never stored in `localStorage`, `sessionStorage`, or Redux.
- Refresh tokens are stored hashed with SHA-256 and rotated atomically on each refresh; replaying an older refresh token returns `401`.
- Deactivating an employee clears their refresh token hash and increments `tokenVersion`, invalidating existing access tokens immediately even if the employee is later reactivated.
- Changing a password updates `passwordChangedAt` (millisecond precision) and rotates both cookies so previously issued tokens stop working.
- Cookie flags (`COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_DOMAIN`) are configured explicitly from environment variables rather than blindly toggled by `NODE_ENV`.

---

## Local Setup

### Prerequisites
- Node.js **22+** and npm
- Running local **MongoDB** instance (`mongodb://127.0.0.1:27017`)
- *(Optional)* ImageKit account private key if testing live cloud avatar uploads

### 1. Install Dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure Environment Variables

Copy the example templates and fill in local values (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Key `backend/.env` variables:

```env
NODE_ENV=development
PORT=4000
MONGO_URL=mongodb://127.0.0.1:27017/crewflow_dev
TEST_MONGO_URL=mongodb://127.0.0.1:27017/crewflow_test
CORS_ORIGINS=http://localhost:5173
JSON_BODY_LIMIT=1mb

# Generate two distinct cryptographically random secrets locally
ACCESS_TOKEN_SECRET=<replace-with-strong-random-secret>
REFRESH_TOKEN_SECRET=<replace-with-different-strong-random-secret>
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d

COOKIE_SECURE=false
COOKIE_SAMESITE=lax
COOKIE_DOMAIN=

# Optional — omit to leave avatar uploads returning graceful 503 with initials fallback
IMAGEKIT_PRIVATE_KEY=

# Optional — public read-only demo mode (disabled by default)
DEMO_MODE_ENABLED=false
DEMO_ADMIN_EMAIL=
DEMO_EMPLOYEE_EMAIL=
DEMO_SESSION_TTL=30m

# Local seed credentials (required only for npm run seed)
SEED_ADMIN_EMAIL=admin@crewflow.local
SEED_ADMIN_PASSWORD=<replace-with-local-admin-password>
SEED_DEMO_PASSWORD=<replace-with-local-demo-password>
```

Key `frontend/.env` variable:

```env
VITE_API_URL=http://localhost:4000/api
```

### 3. Seed Development Data

```bash
cd backend
npm run seed
```

The seed script verifies the target database name, refuses to run when `NODE_ENV=production` or against `*_test` / production-like databases, uses relative dates, and is idempotent — rerunning it does not duplicate records or overwrite existing passwords.

### 4. Run Locally

Start the backend and frontend in separate terminals:

```bash
# Terminal 1 — API (http://localhost:4000)
cd backend
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

### 5. Interactive API Documentation

With the backend running, open:

- Swagger UI: `http://localhost:4000/api/docs`
- Raw OpenAPI 3.0.3 JSON: `http://localhost:4000/api/docs/openapi.json`

---

## Testing, Linting & Builds

```bash
# Backend automated API tests (uses isolated crewflow_test DB, sequential)
cd backend
npm test

# Frontend lint
cd frontend
npm run lint

# Frontend production build
cd frontend
npm run build
```

---

## Important Engineering Decisions

- **Single refresh session per user (v1):** Keeps session state simple on the `Employee` document without adding a separate session store or Redis.
- **No hard employee deletion:** Preserves historical task references while preventing login and clearing stale `Department.manager` links on deactivation.
- **Derived task department:** Avoids storing duplicate department references on `Task`; reporting reflects an assignee's current department membership.
- **Plain JavaScript validators + Mongoose validation:** Keeps validation transparent and dependency-free for readability and maintenance.
- **CSS-based charts & native Kanban drag-and-drop:** Avoids heavy charting or DnD libraries while pairing drag-and-drop with keyboard/mobile arrow controls.
- **Lazy ImageKit initialization:** The API and test suite run cleanly without cloud credentials; avatar upload requests return `503` gracefully and the UI shows initials.

---

## Known Limitations & Trade-Offs

- **Standalone MongoDB (no transactions):** Operations such as task cascade cleanup and last-active-admin rollback use careful ordering and compensating checks rather than multi-document ACID transactions.
- **Task-scoped activity history:** `TaskActivity` records are deleted when their parent task is deleted; this is not an immutable compliance audit log.
- **Public read-only demo sessions:** When `DEMO_MODE_ENABLED=true`, demo visitors receive a short-lived (`30m`) access-only `demo_access` cookie with no refresh token, preventing concurrent recruiters from conflicting over single-session refresh rotation. Every mutating endpoint returns `403` server-side.
- **Access token window after logout:** Because access tokens are stateless JWTs, a copied raw access token remains valid until its `15m` expiration after logout (refresh tokens are revoked immediately; deactivation and password changes also invalidate access tokens immediately via `tokenVersion` and `passwordChangedAt`).
- **Minor login timing difference:** Unknown emails currently return without running a dummy bcrypt comparison.
- **ImageKit avatar storage (optional):** Validated locally with real `IMAGEKIT_PRIVATE_KEY` credentials (upload, HTTPS retrieval, replacement, and old-file deletion) using `@imagekit/nodejs` v7. Intentionally omitted on the public demo deployment, where uploads return a graceful `503` with initials fallback.
- **Free-tier cold starts & restarts:** On Render Free, the API spins down after ~15 minutes of inactivity (30–60s first wake-up) and may occasionally return a brief transient `502` during a service restart before automatically recovering.
- **Cross-tab refresh coordination:** Single-flight refresh coordinates simultaneous requests within one browser tab, not across multiple open tabs.
- **Kanban column cap:** Each column displays up to 100 tasks; List view supports full server-side pagination and filtering.

---

## Origin & Acknowledgments

CrewFlow was developed as an independent full-stack implementation conceptually inspired by the **TeamSync** final project from the **Sheryians Coding School Cohort 3** course. The application code, visual identity, branding, data model refinements, authentication lifecycle improvements, OpenAPI specification, and automated tests were written in a separate workspace while retaining the course's JavaScript MERN stack.

No software license is currently included in this repository.
