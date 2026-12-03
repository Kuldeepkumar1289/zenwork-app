# Zenwork Workspace

Zenwork Workspace is a full-stack employee operations platform for organizations. It combines task delegation, attendance and leave management, team communication, scheduling, performance reporting, and workspace administration.

The frontend is a static HTML/CSS/JavaScript app. The backend is a FastAPI service backed by SQLAlchemy. API schemas are published by FastAPI as OpenAPI, Swagger UI, and ReDoc.

## Contents

- [Live application](#live-application)
- [Product areas](#product-areas)
- [Local development](#local-development)
- [Authentication and roles](#authentication-and-roles)
- [API reference](#api-reference)
- [Data, files, and background jobs](#data-files-and-background-jobs)
- [Deployment notes](#deployment-notes)
- [Verification](#verification)

## Live Application

- Frontend dashboard: [https://zenwork-frontend-1qja.onrender.com/index.html](https://zenwork-frontend-1qja.onrender.com/index.html)
- Sign in or register: [https://zenwork-frontend-1qja.onrender.com/login.html](https://zenwork-frontend-1qja.onrender.com/login.html)
- Backend API base: `https://zenwork-app.onrender.com/api/v1`
- Backend health: [https://zenwork-app.onrender.com/](https://zenwork-app.onrender.com/)
- Interactive API docs: [https://zenwork-app.onrender.com/docs](https://zenwork-app.onrender.com/docs)
- ReDoc: [https://zenwork-app.onrender.com/redoc](https://zenwork-app.onrender.com/redoc)
- OpenAPI JSON: [https://zenwork-app.onrender.com/openapi.json](https://zenwork-app.onrender.com/openapi.json)

The dashboard is the application home after authentication. Use `login.html` to sign in or register a company workspace. Access to the deployed service, its database, and email/media integrations depends on the Render service configuration.

## Product Areas

- **Dashboard:** task and attendance summaries, team live status, performance analytics, notices, and workspace alerts.
- **Tasks:** assignment, status changes, completion review, blockers, attachments, overdue escalation, and task analytics.
- **Attendance & leaves:** punch in/out, attendance history, leave and work-from-home requests, approvals, balances, and regularization.
- **Performance:** team scorecards and performance metrics scoped to organizational hierarchy.
- **Organization:** company hierarchy and member directory.
- **Calendar and events:** schedule meetings, create workspace events, and collect RSVPs.
- **Chats and communications:** notices, chat invitations, direct messages, media sharing, and WebSocket notification events.
- **Queries:** cross-department requests with priority, assignment, and resolution notes.
- **Admin Control:** company overview, employee management, and administrative task/attendance overrides.
- **Team & Focus Tools:** a 45-minute focus timer, daily work summary, team workload and availability, client progress-link creation and preview, and teammate appreciation with a leaderboard. Additional blocker/query and chat-to-task operations are available through the Zen API.
- **Profile and settings:** profile details, avatar, and password change/reset.

## Using the Workspace

The **Team & Focus Tools** panel lets a user enter a title and create a client progress link. The UI uses the API defaults: all company tasks and a seven-day expiry. Existing links can be previewed from the panel. The API supports selecting task IDs, setting an expiry from 1 to 90 days, and revoking links, but those options are not currently provided by this panel. The public portal is read-only; treat its URL as a secret until it expires or is revoked.

The dashboard's **Performance** view provides the performance scorecard. **Team & Focus Tools** shows team workload and presence, focus state, the daily summary, kudos, and the leaderboard according to the signed-in user's company data.

1. Open [the sign-in page](https://zenwork-frontend-1qja.onrender.com/login.html) and choose the company registration option.
2. Enter the company name, optional company code, administrator name, work email, and a password of at least six characters. Registration creates the company workspace and its first admin account.
3. Sign in with the new account. In **Admin Control**, create employee accounts and set each employee's role and reporting manager. The UI displays temporary credentials after account creation; share them privately and have each employee change their password after signing in.
4. Employees sign in using the provided work email and temporary password. Their task, team, and approval views depend on their role and reporting hierarchy.

### Daily employee workflow

1. Sign in at `login.html`. The dashboard shows today's shift, task totals, team activity, notices, and workspace events.
2. Use **Check in** to begin the work session and **Check out** to end it. **Attendance & Leaves** contains balances, monthly history, leave/WFH requests, and attendance regularization.
3. Open **Tasks** to review assigned work. Update its status as work progresses. To finish a task requiring review, submit a completion report; it moves to `PENDING_REVIEW`. An authorized reviewer can approve it as `COMPLETED` or return it to `IN_PROGRESS` with review notes.
4. If work is blocked, report the blocker from the task. Use **Queries** for cross-department help; the Zen Power Suite can create a high-priority query linked to a blocked task, then resolve the query and resume that task together.
5. Use **Chats** to invite teammates, accept pending invitations, message, and share supported media. Use **Calendar** for meetings and **Events** for workspace events and RSVPs.
6. Update personal details under **Profile** and change the password under **Settings & support**. Use **Logout** to end the current session.

### Manager, HR, and admin workflows

- Managers and HR can review pending leave/WFH requests from **Attendance & Leaves**. The attendance API also exposes regularization review endpoints.
- Team leads, managers, and admins can create client progress links in **Zen Power Suite**. Choose a title, optional task IDs, and expiry (1 to 90 days). The public portal is read-only and shows only selected task progress; revoke a link from the suite when access should end. Treat the link as a secret because anyone holding its token can view the portal until it expires or is revoked.
- Admins can add employees, assign roles and managers, inspect workspace totals, and perform administrative user, task, and attendance actions in **Admin Control**.
- The dashboard's **Performance** view and the Zen Power Suite show team scorecard, capacity, presence, focus, pulse summaries, and kudos data according to the signed-in user's company and hierarchy.

## Technology

| Area | Implementation |
|---|---|
| API | FastAPI, Pydantic, OpenAPI |
| Database | SQLAlchemy 2.x; MySQL-compatible database expected by startup SQL |
| Authentication | OAuth2 password form, JWT bearer tokens, bcrypt password hashing |
| Background jobs | APScheduler overdue-task checker |
| Email | Brevo HTTP API for alerts; SMTP for password-reset OTP delivery |
| Media | Local filesystem fallback or Cloudinary |
| Realtime | FastAPI WebSockets |
| Frontend | Static HTML, Tailwind CDN, custom CSS, vanilla JavaScript |
| Server | Uvicorn ASGI |

## Repository Map

```text
.
├── src/
│   ├── main.py                 # FastAPI app, middleware, startup, router registration
│   ├── admin/                  # Admin endpoints and operations
│   ├── analytics/              # Performance scorecard
│   ├── attendance/             # Work sessions, leave/WFH, regularization
│   ├── calendar_events/        # Personal calendar scheduling
│   ├── communications/         # Notices, chat, WebSockets, media uploads
│   ├── events/                 # Workspace events and RSVPs
│   ├── notifications/          # Transactional email delivery
│   ├── queries/                # Inter-department queries
│   ├── tasks/                  # Task workflows, blockers, attachments
│   ├── user/                   # Registration, authentication, profiles, hierarchy
│   ├── utils/                  # Database, settings, security, dependencies
│   ├── worker/                 # Scheduled overdue-task monitoring
│   └── zen_features/           # Focus, capacity, pulse, portal, kudos features
├── frontend/
│   ├── index.html              # Main dashboard shell
│   ├── login.html              # Sign-in, registration, password reset
│   ├── css/                    # Daylight theme and section styles
│   └── js/                     # API client and feature modules
├── uploads/                    # Local upload storage
├── requirements.txt
└── README.md
```

## Local Development

### Requirements

- Python 3.10+
- MySQL or a compatible MySQL database
- pip and Python virtual-environment support
- SMTP credentials to deliver password-reset OTPs
- Optional: Brevo API credentials for email alerts; Cloudinary credentials for persistent media

Some startup compatibility statements use MySQL-specific SQL. Although SQLAlchemy drivers for PostgreSQL are listed, PostgreSQL compatibility of the current startup/schema code is not guaranteed.

### Install

From the repository root:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Create the database before starting the API:

```sql
CREATE DATABASE zenwork_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### Configure

Create a `.env` file at the repository root. Replace the sample credentials and generate a unique secret for each environment:

```dotenv
DATABASE_URL=mysql+pymysql://zenwork_user:replace-me@localhost:3306/zenwork_db
SECRET_KEY=replace-with-a-long-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

# Password reset OTP delivery (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@example.com
SMTP_PASS=your-smtp-app-password

# Optional transactional alerts via Brevo
BREVO_API_KEY=
FROM_EMAIL=no-reply@example.com
FROM_NAME=Zenwork Workspace

# Optional persistent media storage; set either CLOUDINARY_URL or all three values
CLOUDINARY_URL=
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | Yes for a non-default database | SQLAlchemy connection string. The code has a local MySQL fallback; do not rely on it outside development. |
| `SECRET_KEY` | Yes in every deployed environment | Signs and verifies JWTs. The built-in fallback is public in source and is not secure. |
| `ALGORITHM` | No | JWT algorithm; defaults to `HS256`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | JWT lifetime; defaults to 1440 minutes. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | For password-reset email | SMTP transport for OTP messages. When missing, OTP delivery is not configured. |
| `BREVO_API_KEY` | Optional | Enables Brevo transactional emails for overdue-task alerts. Without it, alert details are logged to the application console. |
| `FROM_EMAIL`, `FROM_NAME` | Optional | Brevo sender identity. |
| `CLOUDINARY_URL` or `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Optional | Enables Cloudinary media uploads. Without Cloudinary, files are written locally. |

Keep `.env` out of version control. The repository `.gitignore` excludes it.

### Start the API

```bash
uvicorn src.main:app --reload --host 127.0.0.1 --port 8000
```

API root and documentation:

- Health: `http://127.0.0.1:8000/`
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`
- OpenAPI: `http://127.0.0.1:8000/openapi.json`

### Start the frontend

In another terminal:

```bash
cd frontend
python -m http.server 3000
```

Open `http://127.0.0.1:3000/login.html`. The frontend API URL is set near the top of [frontend/js/api.js](frontend/js/api.js). For local development, set it to `http://127.0.0.1:8000/api/v1`; the checked-in value targets the deployed backend. The backend CORS allowlist is configured in [src/main.py](src/main.py).

## Authentication and Roles

The login endpoint follows the OAuth2 password form, so the credentials are form-encoded with `username` set to the user's email and `password` set to their password. Successful login returns a bearer token. Protected HTTP endpoints expect:

```http
Authorization: Bearer <access_token>
```

The role tiers are `INTERN`, `MEMBER`, `TEAM_LEAD`, `MANAGER`, `HR`, and `ADMIN`. Access and data visibility are enforced by endpoint-specific role checks, reporting hierarchy, and company membership; not every endpoint uses the same role rule. The registration flow creates a company workspace and its initial organization admin. Admins can add employees through the admin employee endpoint.

Example login:

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/users/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin@example.com&password=your-password"
```

Passwords can also be changed while signed in or reset using an email OTP. OTP delivery uses SMTP; configure `SMTP_USER` and `SMTP_PASS` for that flow.

## API Reference

All HTTP routes below are prefixed by `/api/v1`. Unless marked **Public**, routes require a bearer token. Request and response models, required fields, validation constraints, and status codes are available in the generated OpenAPI docs. JSON is used for normal request bodies; login is URL-encoded and file uploads are `multipart/form-data`.

### Users and authentication

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/users/register` | Public | Create an organization and initial admin. |
| POST | `/users/login` | Public | Exchange email/password for a JWT. |
| GET | `/users/me` | Signed in | Read current user profile. |
| PATCH | `/users/me/profile` | Signed in | Update name, designation, or avatar URL. |
| GET | `/users/org-tree` | Signed in | Read the company organization tree. |
| POST | `/users/admin/add-employee` | Admin | Add an employee to the admin's workspace. |
| POST | `/users/change-password` | Signed in | Change the current password. |
| POST | `/users/forgot-password/send-otp` | Public | Send a password-reset OTP. |
| POST | `/users/forgot-password/verify-reset` | Public | Verify OTP and set a new password. |

### Tasks

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/tasks` | List tasks visible to the user or create/delegate a task. |
| PATCH | `/tasks/{task_id}/status` | Change status; task statuses include `TODO`, `IN_PROGRESS`, `BLOCKED`, `PENDING_REVIEW`, and `COMPLETED`. |
| GET | `/tasks/analytics` | Task status and bottleneck counts for the user's scope. |
| POST | `/tasks/{task_id}/block` | Report a blocker. |
| PATCH | `/tasks/blockers/{blocker_id}/resolve` | Resolve a blocker. |
| GET | `/tasks/escalations` | List active blockers in the user's scope. |
| POST | `/tasks/trigger-escalation-check` | Run the overdue-task scan immediately. Any signed-in user can call this route. |
| POST | `/tasks/{task_id}/attachment` | Attach a file to a task (`multipart/form-data`, field `file`). |

Task priorities are `LOW`, `MEDIUM`, `HIGH`, and `CRITICAL`. Task assignment, review, and visibility depend on the user's role and reporting hierarchy.

### Attendance and leave

| Method | Path | Purpose |
|---|---|---|
| GET | `/attendance/quotas` | Read leave and WFH balances. |
| POST | `/attendance/punch-in` | Start today's work session. |
| POST | `/attendance/punch-out` | End today's work session. |
| GET | `/attendance/me/today` | Read today's attendance state. |
| GET | `/attendance/me/history?month=YYYY-MM` | Read monthly attendance history. |
| GET | `/attendance/team?target_date=YYYY-MM-DD` | Read team attendance summary. |
| GET | `/attendance/team/live-status` | Read today's company check-in, WFH, and leave status. |
| GET | `/attendance/verification-status` | Read the client/IP and face-registration verification state. |
| POST | `/attendance/face/enroll` | Store a browser-generated face descriptor for the signed-in employee. |
| DELETE | `/attendance/face/{user_id}` | Admin-only reset of an employee's registered face descriptor. |
| GET | `/attendance/office-network` | Admin-only read of the configured office network allowlist. |
| PUT | `/attendance/office-network` | Admin-only update of the configured office network allowlist. |
| POST | `/attendance/leaves` | Request leave or WFH. |
| GET | `/attendance/leaves` | List leave/WFH requests scoped to the user's role. |
| PATCH | `/attendance/leaves/{request_id}/review` | Approve or reject a leave/WFH request. |
| POST | `/attendance/regularize` | Submit an attendance correction request. |
| GET | `/attendance/regularizations` | List regularization requests visible to the user. |
| PATCH | `/attendance/regularizations/{request_id}/review` | Review a regularization request. |

### Performance, calendar, and events

| Method | Path | Purpose |
|---|---|---|
| GET | `/analytics/scorecard` | Read a hierarchy-scoped performance scorecard. |
| POST | `/calendar` | Schedule a meeting or calendar item. |
| GET | `/calendar/me` | List the signed-in user's calendar items. |
| GET, POST | `/events` | List company events or create an event. |
| POST | `/events/{event_id}/rsvp` | Set RSVP to `GOING`, `MAYBE`, or `NO`. |
| DELETE | `/events/{event_id}` | Delete an event if organizer, HR, or Admin. |

Calendar scheduling and workspace events are separate API resources.

### Queries and communications

| Method | Path | Purpose |
|---|---|---|
| POST, GET | `/queries` | Create or list inter-department queries. |
| PATCH | `/queries/{query_id}/resolve` | Resolve/reject a query with notes. |
| POST, GET | `/communications` | Create or list workspace notices visible to the user. |
| POST | `/communications/chat/invite` | Invite a teammate to a direct conversation. |
| GET | `/communications/chat/invites/pending` | List pending chat invitations. |
| PATCH | `/communications/chat/invites/{request_id}/respond` | Accept or reject an invitation. |
| POST | `/communications/chat/messages` | Send a direct message. |
| GET | `/communications/chat/messages/{partner_id}` | Read conversation history. |
| WebSocket | `/communications/ws?token={JWT}` | Connect for realtime workspace notifications. |

For local development, use `ws://127.0.0.1:8000/api/v1/communications/ws?token=...`; use `wss://` for HTTPS deployments. The WebSocket expects the JWT as a query parameter rather than an Authorization header.

### Media uploads

| Method | Path | Purpose |
|---|---|---|
| POST | `/media/upload` | Upload supported audio, video, image, document, or ZIP files. |
| POST | `/media/upload-voice` | Upload an audio/voice recording. |

The `file` multipart field is required. The media router validates file extensions against its allowlist. Task attachments use a separate endpoint and do not apply the same extension allowlist. Local uploads are served from `/static/uploads/{filename}` and `/uploads/{filename}`. Cloudinary is used when configured; local disk is the fallback.

### Administration

These routes require the organization admin role:

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/overview` | Read company workspace metrics. |
| PATCH, DELETE | `/admin/users/{user_id}` | Update a user's role/manager or remove the user. |
| PATCH, DELETE | `/admin/tasks/{task_id}` | Override or delete a task. |
| PATCH | `/admin/attendance/{attendance_id}` | Override attendance details. |

### Zen Power Suite

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/zen/capacity` | Signed in | Read team workload, presence, availability, and focus state. |
| POST | `/zen/focus/start` | Signed in | Start a focus session. |
| POST | `/zen/focus/stop` | Signed in | Stop the current focus session. |
| POST | `/zen/tasks/{task_id}/escalate-blocker` | Signed in | Mark a task blocked and create a linked high-priority query. |
| POST | `/zen/queries/{query_id}/resolve-and-unlock` | Signed in | Resolve a query and resume its linked blocked task. |
| POST | `/zen/chat-to-task` | Signed in | Create a task from text or a direct message. |
| GET | `/zen/pulse/eod-draft` | Signed in | Generate an end-of-day work summary. |
| GET | `/zen/pulse/morning-digest` | Signed in | Generate team attendance and task digest. |
| POST, GET | `/zen/magic-links` | Manager, Team Lead, Admin for creation; signed in for listing | Create or list read-only client progress links. |
| DELETE | `/zen/magic-links/{link_id}` | Signed in | Revoke a client progress link. |
| GET | `/zen/public/portal/{token}` | Public | Read a valid, unexpired client progress portal. |
| POST | `/zen/kudos` | Signed in | Send peer kudos to a teammate in the same company. |
| GET | `/zen/kudos/leaderboard` | Signed in | Read the kudos and on-time streak leaderboard. |

## Data, Files, and Background Jobs

- At startup, `Base.metadata.create_all()` creates missing SQLAlchemy tables. It does not update existing tables safely. Some router modules run best-effort compatibility `ALTER TABLE` statements; these are not a replacement for migrations.
- Alembic is installed, but this repository does not currently define a documented migration history/workflow. Create and test migrations before deploying model changes to an existing database.
- The overdue-task checker starts with the FastAPI lifespan and scans every 15 minutes. It handles overdue `TODO`, `IN_PROGRESS`, and `PENDING_REVIEW` tasks. It alerts assignees and managers, or the manager for pending review. Alert email uses Brevo when configured and otherwise logs a simulation to server output.
- The task escalation-check endpoint can run the same scan on demand.
- Local media storage writes to `uploads/`. Render's local filesystem may be ephemeral; configure Cloudinary or a persistent disk if uploaded files must survive restarts/redeploys.
- Password reset OTP email is sent over SMTP and is separate from the Brevo alert integration.

## Deployment Notes

The live frontend is served from `zenwork-frontend-1qja.onrender.com`; frontend API calls target `zenwork-app.onrender.com`. When deploying another frontend, update `API_BASE_URL` in [frontend/js/api.js](frontend/js/api.js) and add that origin to the CORS allowlist in [src/main.py](src/main.py). For another API host, update the frontend API URL and the backend CORS origins together.

Before a production deployment:

1. Set a strong, unique `SECRET_KEY`, a production `DATABASE_URL`, and appropriate token lifetime in the backend environment.
2. Configure the deployed frontend origin in CORS; avoid broad origins when credentials are enabled.
3. Configure SMTP for password-reset OTPs and Brevo if real overdue-task notifications are required.
4. Configure Cloudinary or persistent storage for uploads.
5. Apply schema migrations before starting new application code. Do not rely on `create_all()` to migrate existing tables.
6. Confirm database backups, HTTPS, and secret rotation policies with the hosting provider.

The source contains a default JWT secret for local convenience. It is not safe for a public deployment. The API's global exception handler also returns exception text in its response; review this behavior before using the service for sensitive production workloads.

## Verification

There is no automated test suite currently included in the repository, and no `Makefile`, Docker configuration, or migration workflow is provided. For a local smoke check:

1. Start the API and verify `/`, `/docs`, and `/openapi.json`.
2. Start the frontend and open `login.html`.
3. Register a test workspace and sign in as the initial admin.
4. Create an employee and assign a reporting manager.
5. Exercise task creation, status review, punch in/out, leave review, chat, and one Zen feature.
6. Use Swagger UI/OpenAPI for exact request schemas and validation behavior.

Before a significant backend or database change, run a syntax check and a small API smoke test:

```bash
python -m compileall src
python -m uvicorn src.main:app --host 127.0.0.1 --port 8000
```

The current application should be treated as a development-capable monolith, not as a production-ready deployment, until automated tests, migration tooling, secret management, and production database workflows are added.