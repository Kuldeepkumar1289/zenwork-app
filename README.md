# Zenwork Workspace

Zenwork is a browser-based workspace for employee operations. It brings task delegation, attendance, team communication, calendar events, and organization-level reporting together in one dashboard.

## Contents

- [Live Application](#live-application)
- [Capabilities](#capabilities)
- [Using the Workspace](#using-the-workspace)
- [Technology](#technology)
- [Repository Layout](#repository-layout)
- [Local Development](#local-development)
- [Configuration](#configuration)
- [API Overview](#api-overview)
- [Deployment on Render](#deployment-on-render)
- [Operational Notes](#operational-notes)
- [Verification](#verification)

## Live Application

- Frontend: [https://zenwork-frontend-1qja.onrender.com/index.html](https://zenwork-frontend-1qja.onrender.com/index.html)
- Sign in or register: [https://zenwork-frontend-1qja.onrender.com/login.html](https://zenwork-frontend-1qja.onrender.com/login.html)
- API health: [https://zenwork-app.onrender.com/](https://zenwork-app.onrender.com/)
- Interactive API reference: [https://zenwork-app.onrender.com/docs](https://zenwork-app.onrender.com/docs)
- ReDoc: [https://zenwork-app.onrender.com/redoc](https://zenwork-app.onrender.com/redoc)
- OpenAPI JSON: [https://zenwork-app.onrender.com/openapi.json](https://zenwork-app.onrender.com/openapi.json)

The frontend is a static HTML, CSS, and JavaScript application. It calls the separately deployed FastAPI service at `https://zenwork-app.onrender.com/api/v1`.

## Capabilities

- Account registration, login, password reset, employee administration, profiles, and reporting hierarchy.
- Task delegation, status tracking, blockers, attachments, deadline escalation, and task analytics.
- Attendance check-in/check-out, office-network and face verification, leave/WFH requests, and attendance regularization.
- Team and direct messaging, WebSocket chat updates, and voice/file uploads.
- Calendar events, RSVPs, organization queries, performance scorecards, and administrator tools.
- Focus sessions, workload/capacity views, daily pulse summaries, client magic links, and peer kudos.

Access to records and actions is scoped by the signed-in user and their role or reporting hierarchy. The API uses bearer JWTs for authenticated requests.

## Using the Workspace

1. Open [the sign-in page](https://zenwork-frontend-1qja.onrender.com/login.html) and register a company workspace. Registration creates its first administrator account.
2. Sign in as the administrator and use **Admin Control** to add employee accounts, assign roles, and set reporting managers. Share temporary credentials privately and ask employees to change their passwords after signing in.
3. Employees use the dashboard for shift status, tasks, team activity, notices, and workspace events. Use **Attendance & Leaves** for punch in/out, balances, monthly history, leave/WFH requests, and attendance regularization.
4. In **Tasks**, review assigned work and update its status. Work requiring approval can be submitted for review; a reviewer can complete it or return it with notes. Report blockers from the task. **Queries** can be used to request cross-department help.
5. Use **Chats** for invitations, direct messages, and supported media; **Calendar** for meetings; and **Events** for workspace events and RSVPs.
6. Update personal details under **Profile**, manage passwords in **Settings & support**, and use **Logout** to end the session.

Managers and HR can review leave/WFH requests. Team leads, managers, and admins can create client progress links through **Zen Power Suite**. The public portal is read-only; anyone holding its token can view the selected task progress until the link expires or is revoked. Treat the URL as a secret. The API supports selecting task IDs and expiry from 1 to 90 days; the current panel uses its API defaults.

The role tiers are `INTERN`, `MEMBER`, `TEAM_LEAD`, `MANAGER`, `HR`, and `ADMIN`. Access is enforced by endpoint-specific role checks, company membership, and reporting hierarchy; not every endpoint follows the same role rule.

## Technology

- Frontend: static HTML, CSS, and browser JavaScript; Tailwind CSS and Google Fonts are loaded from CDNs.
- Backend: Python, FastAPI, Pydantic, SQLAlchemy, and Uvicorn.
- Persistence: SQLAlchemy database connection; MySQL is the local default, and the dependencies include MySQL and PostgreSQL drivers.
- Supporting services: optional Redis response cache, optional Cloudinary media storage, SMTP password-reset mail, and Brevo transactional email alerts.

## Repository Layout

```text
frontend/                 Static pages, styles, and browser-side feature modules
src/main.py               FastAPI app, middleware, routers, and application lifecycle
src/admin/                Administrative endpoints and logic
src/analytics/            Performance reporting
src/attendance/           Attendance, leave, WFH, and regularization
src/calendar_events/      Calendar event endpoints and models
src/communications/       Messaging, WebSocket, and media endpoints
src/events/               Workspace events and RSVPs
src/notifications/        Email and shift-reminder services
src/queries/              Organization queries
src/tasks/                Task, blocker, and escalation workflows
src/user/                 Authentication, profiles, and organization hierarchy
src/utils/                Database, settings, dependencies, and security
src/worker/               Scheduled and background task processing
src/zen_features/         Focus, pulse, capacity, magic-link, and kudos features
uploads/                  Local fallback location for uploaded files
requirements.txt          Python dependencies
```

## Local Development

Use Python 3.10 or newer. Create a virtual environment and install dependencies:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Set up a MySQL database, then configure the environment before starting the API. For example:

```bash
export DATABASE_URL='mysql+pymysql://USER:PASSWORD@localhost:3306/zenwork_db'
export SECRET_KEY="$(python -c 'import secrets; print(secrets.token_urlsafe(48))')"
```

Start the backend from the repository root:

```bash
uvicorn src.main:app --reload --host 0.0.0.0 --port 8000
```

The API is available at `http://localhost:8000`, with OpenAPI docs at `http://localhost:8000/docs`.

To serve the frontend locally, use another terminal:

```bash
python -m http.server 5500 --directory frontend
```

Open `http://localhost:5500`. The browser API base URL is currently set in `frontend/js/api.js` to the production API. To develop against a local backend, change that constant to `http://localhost:8000/api/v1`; restore the production value before publishing. The backend CORS configuration allows localhost port 5500.

## Configuration

Set configuration in the process environment or a local `.env` file. Do not commit `.env` files, API keys, passwords, production database URLs, or employee data.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | SQLAlchemy database URL. Defaults to a local MySQL URL in `src/utils/settings.py`. |
| `SECRET_KEY` | Yes in production | JWT signing secret. The built-in fallback is for local development only and must be overridden in deployed environments. |
| `ALGORITHM` | No | JWT algorithm; defaults to `HS256`. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | JWT lifetime; defaults to 1440 minutes. |
| `REDIS_URL` | No | Redis connection URL. If unset or unavailable, API caching falls back to process memory. |
| `CLOUDINARY_URL` | No | Cloudinary connection string for hosted media storage. |
| `CLOUDINARY_CLOUD_NAME` | No | Cloudinary cloud name when configuring credentials separately. |
| `CLOUDINARY_API_KEY` | No | Cloudinary API key when configuring credentials separately. |
| `CLOUDINARY_API_SECRET` | No | Cloudinary API secret when configuring credentials separately. |
| `SMTP_HOST` | For password-reset email | SMTP server; defaults to `smtp.gmail.com`. |
| `SMTP_PORT` | For password-reset email | SMTP port; defaults to `587`. |
| `SMTP_USER` | For password-reset email | SMTP account username/sender. |
| `SMTP_PASS` | For password-reset email | SMTP account password or provider app password. |
| `BREVO_API_KEY` | For Brevo alerts | Brevo API key for transactional notification email. |
| `FROM_EMAIL` | For Brevo alerts | Sender address; `BREVO_SENDER_EMAIL` is also accepted. |
| `FROM_NAME` | No | Sender display name; defaults to `Zenwork Workspace`. |

Redis and media/email integrations are optional for basic operation. Without Cloudinary, uploaded files use local `uploads/` storage; local filesystem uploads may not persist across redeploys or instance replacement on hosted platforms.

## API Overview

All HTTP routes use the `/api/v1` prefix. Unless stated otherwise, routes require a bearer token. Request/response models, validation constraints, and status codes are available through the live or local OpenAPI documentation. Normal request bodies use JSON; login uses URL-encoded form fields, and file uploads use `multipart/form-data`.

### Authentication and users

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/users/register` | Create an organization and its initial admin. |
| `POST` | `/users/login` | Exchange email/password for a JWT. Form field `username` contains the email. |
| `GET` | `/users/me` | Read the current user profile. |
| `PATCH` | `/users/me/profile` | Update profile details. |
| `GET` | `/users/org-tree` | Read the company organization tree. |
| `POST` | `/users/admin/add-employee` | Add an employee to the admin's workspace. |
| `POST` | `/users/change-password` | Change the signed-in user's password. |
| `POST` | `/users/forgot-password/send-otp` | Send a password-reset OTP by email. |
| `POST` | `/users/forgot-password/verify-reset` | Verify an OTP and reset the password. |

### Tasks and attendance

| Method | Path | Purpose |
| --- | --- | --- |
| `GET`, `POST` | `/tasks` | List visible tasks or create/delegate a task. |
| `PATCH` | `/tasks/{task_id}/status` | Change task status (`TODO`, `IN_PROGRESS`, `BLOCKED`, `PENDING_REVIEW`, `COMPLETED`). |
| `GET` | `/tasks/analytics` | Task status and bottleneck counts for the user's scope. |
| `POST` | `/tasks/{task_id}/block` | Report a blocker. |
| `PATCH` | `/tasks/blockers/{blocker_id}/resolve` | Resolve a blocker. |
| `GET` | `/tasks/escalations` | List active blockers in the user's scope. |
| `POST` | `/tasks/trigger-escalation-check` | Run an overdue-task scan on demand. |
| `POST` | `/tasks/{task_id}/attachment` | Attach a file (`multipart/form-data`, field `file`). |
| `GET` | `/attendance/quotas` | Read leave and WFH balances. |
| `POST` | `/attendance/punch-in` | Start today's work session. |
| `POST` | `/attendance/punch-out` | End today's work session. |
| `GET` | `/attendance/me/today` | Read today's attendance state. |
| `GET` | `/attendance/me/history?month=YYYY-MM` | Read monthly attendance history. |
| `GET` | `/attendance/team` | Read a team attendance summary. |
| `GET` | `/attendance/team/live-status` | Read company check-in, WFH, and leave status. |
| `GET` | `/attendance/verification-status` | Read office-network and face-verification state. |
| `POST` | `/attendance/face/enroll` | Register a face descriptor for the signed-in user. |
| `GET`, `PUT` | `/attendance/office-network` | Read or update the office-network allowlist (admin). |
| `POST`, `GET` | `/attendance/leaves` | Submit or list leave/WFH requests. |
| `PATCH` | `/attendance/leaves/{request_id}/review` | Approve or reject a leave/WFH request. |
| `POST`, `GET` | `/attendance/regularize` and `/attendance/regularizations` | Submit or list attendance corrections. |
| `PATCH` | `/attendance/regularizations/{request_id}/review` | Review an attendance correction. |

### Other feature groups

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/analytics/scorecard` | Read a hierarchy-scoped performance scorecard. |
| `POST`, `GET` | `/calendar` and `/calendar/me` | Create or list calendar items. |
| `GET`, `POST` | `/events` | List company events or create an event. |
| `POST`, `DELETE` | `/events/{event_id}/rsvp` and `/events/{event_id}` | RSVP or delete an event when authorized. |
| `POST`, `GET` | `/queries` | Create or list inter-department queries. |
| `PATCH` | `/queries/{query_id}/resolve` | Resolve or reject a query with notes. |
| `POST`, `GET` | `/communications` | Create or list workspace notices. |
| `POST` | `/communications/chat/messages` | Send a direct message. |
| `GET` | `/communications/chat/messages/{partner_id}` | Read conversation history. |
| `POST` | `/communications/chat/invite` | Invite a teammate to a direct conversation. |
| `PATCH` | `/communications/chat/invites/{request_id}/respond` | Accept or reject an invitation. |
| WebSocket | `/communications/ws?token={JWT}` | Connect to realtime communications; the token is passed as a query parameter. |
| `POST` | `/media/upload`, `/media/upload-voice` | Upload supported media using the `file` multipart field. |
| `GET`, `PATCH`, `DELETE` | `/admin/...` | Administrative overview and user/task/attendance operations. |
| Various | `/zen/...` | Capacity, focus, blocker/query workflows, pulse summaries, magic links, and kudos. |

For local development, the communications WebSocket uses `ws://127.0.0.1:8000/api/v1/communications/ws?token=...`; use `wss://` for HTTPS deployments. Media endpoints use a file-extension allowlist. Task attachments use a separate endpoint. Local uploads are served under `/static/uploads/` and `/uploads/`.

## Deployment on Render

The frontend and API are separate Render services. No Render Blueprint file is included in this repository, so configure the services in the Render dashboard or add a Blueprint separately.

### Static frontend

1. Create a Render Static Site from the repository and select the deployment branch.
2. Set the root directory to `frontend`.
3. Use `.` as the publish directory. No frontend build command is required.
4. Confirm `frontend/js/api.js` points at the deployed API base URL.

The configured production frontend URL is `https://zenwork-frontend-1qja.onrender.com/index.html`.

### FastAPI backend

1. Create a Render Web Service from the same repository.
2. Set the root directory to the repository root and the build command to `pip install -r requirements.txt`.
3. Set the start command to `uvicorn src.main:app --host 0.0.0.0 --port $PORT`.
4. Configure `DATABASE_URL` and a strong, unique `SECRET_KEY` as Render environment variables. Add `REDIS_URL`, email settings, and Cloudinary settings when those integrations are enabled.
5. Keep the frontend origin in the CORS allowlist in `src/main.py`.
6. After deployment, check the root health endpoint and `/docs`, then sign in through the frontend and verify core workflows.

The production frontend currently targets `https://zenwork-app.onrender.com/api/v1`; update that value and the backend CORS allowlist together if the API host or frontend domain changes. Render deploys new revisions according to the service's configured branch and auto-deploy settings.

## Operational Notes

- `Base.metadata.create_all()` creates missing SQLAlchemy tables at startup, and router modules attempt best-effort compatibility `ALTER TABLE` statements. These do not safely migrate existing schemas. Alembic is installed, but this repository does not define a documented migration history/workflow; create and test migrations before deploying model changes. Some startup statements are MySQL-specific, so PostgreSQL compatibility is not guaranteed.
- The overdue-task checker runs every 15 minutes within the API process. Avoid running multiple API instances with independent schedulers unless duplicate scheduled work is acceptable or the scheduler is moved to a single worker.
- The checker processes overdue `TODO`, `IN_PROGRESS`, and `PENDING_REVIEW` tasks. Email alerts use Brevo when configured; without it, alert details are logged. Password-reset OTP mail uses SMTP and is configured separately.
- The API response cache uses Redis when configured and falls back to per-process memory otherwise. Cache contents are not shared across instances without Redis.
- The app uses camera access for face enrollment/verification and browser network information for office attendance checks. Browser permissions and the deployed origin's HTTPS are required for camera access.
- Local uploads may be ephemeral on Render. Configure Cloudinary or persistent storage when uploaded files must survive restarts or redeployments.
- Keep production secrets in Render's environment settings. Do not publish real employee CSVs, credentials, or uploaded files in the repository.
- The source currently contains a default JWT secret for local convenience; it is public and unsafe for deployment. The global exception handler currently includes exception text in responses; review this behavior before using the service for sensitive production workloads.

## Verification

There is no automated test suite currently included in the repository, and no Docker configuration or documented migration workflow is provided. For a local smoke check:

1. Start the API and verify `/`, `/docs`, and `/openapi.json`.
2. Start the frontend and open `login.html`.
3. Register a test workspace and sign in as its initial admin.
4. Create an employee and assign a reporting manager.
5. Exercise task creation/review, attendance, leave review, chat, and one Zen feature.
6. Use Swagger UI for exact request schemas and validation behavior.

For a backend syntax check, run `python -m compileall src`. Then run the API locally and check the health endpoint and the key authenticated workflows.