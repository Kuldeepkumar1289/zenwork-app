# Zenwork

Zenwork is an internal company workspace for task delegation, attendance, team presence, leaves and WFH, organization hierarchy, communications, queries, events, and administrative operations.

**Production services**

| Component | URL |
|---|---|
| Backend API | https://zenwork-app.onrender.com |
| API base | https://zenwork-app.onrender.com/api/v1 |
| Frontend | https://zenwork-frontend-1qja.onrender.com |
| API health check | https://zenwork-app.onrender.com/ |
| Interactive API docs | https://zenwork-app.onrender.com/docs |

## 1. Project Overview & Key Capabilities

### Authentication and session persistence

- JWT login with configurable signing key, algorithm, and access-token lifetime.
- Frontend tokens are synchronized across `localStorage` and `sessionStorage`, keeping sessions active across tabs and browser restarts.
- A session ends only through the explicit `logout()` flow.
- Supported roles: `ADMIN`, `HR`, `MANAGER`, and `MEMBER`.

### Dashboard and live presence

- Live employee status: `CHECKED_IN`, `CHECKED_OUT`, `WFH`, `ON_LEAVE`, and `NOT_CHECKED_IN`.
- Team conversations and direct chat invitation flow.
- Workspace notices, alerts, calendar events, and meetings.
- Quick navigation between dashboard, attendance, tasks, organization, queries, chats, profile, settings, and administration.

### Attendance, leave, WFH, and regularization

- Daily check-in and check-out flow.
- Office Wi-Fi, WFH, and face-verification controls.
- Weekly and monthly attendance history.
- Leave and WFH applications with manager or HR review queues.
- Leave/WFH quotas and attendance regularization requests.

### Tasks and organization

- Task delegation, status tracking, blockers, escalation checks, and task attachments.
- Organization hierarchy through `/users/org-tree`.
- Internal inter-department helpdesk queries.
- Role-based visibility and company-isolated admin controls.

### Settings and support

- Notification and chat preferences, including chat approval guard and mute-on-voice-join behavior.
- Shift reminders and week-start preference.
- Ambient sky theme and compact-card preference.
- Password change and forgot-password OTP flow.
- Support diagnostics copy and application feedback controls.

## 2. System Architecture & Tech Stack

```mermaid
flowchart LR
    Browser[Static Zenwork frontend] -->|HTTPS REST + Bearer JWT| RenderAPI[FastAPI on Render]
    RenderAPI -->|SQLAlchemy / mysql+pymysql| TiDB[(TiDB Cloud)]
    RenderAPI -->|REDIS_URL| Redis[(Render Redis / Key-Value)]
    RenderAPI -->|HTTPS| Cloudinary[Cloudinary media]
    RenderAPI -->|HTTPS API| Brevo[Brevo transactional email]
    UptimeRobot[UptimeRobot] -->|Keep-alive requests| RenderAPI
```

| Layer | Technology |
|---|---|
| Backend | Python, FastAPI, Uvicorn |
| Data access | SQLAlchemy, PyMySQL, TiDB Cloud |
| Authentication | JWT with Python-JOSE, bcrypt passwords |
| Cache | Render Redis/Key-Value with an in-process memory fallback |
| Scheduling | APScheduler, 15-minute overdue-task escalation scan |
| Frontend | Static HTML/CSS and modular vanilla JavaScript |
| Media | Cloudinary; local `uploads/` fallback remains available |
| Email | Brevo API for transactional email and OTP-related flows |
| Hosting | Render web services and GitHub `main` auto-deploy |

The backend mounts feature routers under `/api/v1`. It also serves uploaded files from `/static/uploads` and `/uploads`, where applicable.

### Request and cache behavior

- The frontend sends `Authorization: Bearer <token>` for protected API calls.
- API cache keys include route, query, and a short hash of the authorization header, limiting cross-user cache reuse.
- Mutating requests invalidate/bump the cache version.
- Redis is preferred when `REDIS_URL` is available; the middleware falls back to an in-process cache if Redis is unavailable.
- CORS responses permit only configured production/local origins. Cached responses reconstruct CORS headers so they do not emit duplicate `Access-Control-Allow-Origin` values.
- GET requests may receive a single retry for cold-start or transient fetch failures. `502`, `503`, and `504` responses are included in this retry handling.

## 3. Repository & Module Map

| Path | Responsibility |
|---|---|
| `src/main.py` | FastAPI app creation, lifespan/scheduler startup, CORS, router mounting, uploads, cache middleware |
| `src/utils/db.py` | SQLAlchemy engine, session factory, connection pooling |
| `src/utils/settings.py` | Environment-backed database and JWT settings |
| `src/utils/security.py` | Password hashing and JWT creation/decoding |
| `src/utils/dependencies.py` | Current-user authentication dependency |
| `src/zen_cache.py` | Redis/in-memory response cache implementation |
| `src/user/` | Registration, login, profile, hierarchy, password reset and OTP |
| `src/attendance/` | Punches, verification, leaves, WFH, quotas, regularization and live status |
| `src/tasks/` | Task CRUD/status, blockers, attachments and escalation analytics |
| `src/queries/` | Inter-department helpdesk queries and resolution |
| `src/communications/` | Notices, chat invitations, direct messages and WebSockets |
| `src/calendar_events/` | Personal calendar event operations |
| `src/events/` | Workspace events and RSVP operations |
| `src/admin/` | Company workspace metrics and administrative overrides |
| `src/analytics/` | Performance scorecard data |
| `src/notifications/` | Brevo email and shift-reminder services |
| `src/worker/` | Scheduled overdue-task escalation watcher |
| `src/zen_features/` | Zenwork productivity and workspace features |
| `frontend/index.html` | Main workspace page |
| `frontend/login.html` | Login and registration entry point |
| `frontend/portal.html` | Public portal page |
| `frontend/js/api.js` | API base URL, JWT storage, logout, caching and fetch retry logic |
| `frontend/js/dashboard.js` | Dashboard, live presence and team data |
| `frontend/js/attendance_ui.js` | Attendance, leave, WFH and regularization UI |
| `frontend/js/ui_kit.js` | Shared UI and live-presence helpers |
| `frontend/js/settings_ui.js` | Workspace preferences and support controls |
| `frontend/js/profile_ui.js` | Profile and session UI |
| `frontend/js/login.js` | Login and registration behavior |

### Main backend route families

All routes below are relative to `/api/v1`.

| Prefix | Purpose |
|---|---|
| `/users` | Login, profile, organization tree, password reset and employee registration |
| `/attendance` | Punch-in/out, verification, attendance history, live status, leaves, WFH and regularization |
| `/tasks` | Task delegation, statuses, analytics, blockers and attachments |
| `/queries` | Internal helpdesk query creation, listing and resolution |
| `/communications` | Notices, chat invites, direct messages and WebSocket chat |
| `/calendar-events` | Calendar event operations |
| `/events` | Workspace events and RSVP operations |
| `/admin` | Company-level admin overview and overrides |
| `/analytics` | Performance scorecard |
| `/media` | Voice, image, document and media uploads |
| `/zen` | Additional Zenwork workspace features |

Use the live OpenAPI schema at `/docs` as the authoritative route and request-body reference.

## 4. Environment Variables & Local Setup

### Environment file

Create a `.env` file in the repository root. `.env` is ignored by Git.

```dotenv
DATABASE_URL=mysql+pymysql://USER:PASSWORD@HOST:4000/DATABASE
SECRET_KEY=replace-with-a-long-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=525600

REDIS_URL=redis://localhost:6379/0

CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
# CLOUDINARY_URL=cloudinary://API_KEY:API_SECRET@CLOUD_NAME

BREVO_API_KEY=your-brevo-api-key
FROM_EMAIL=no-reply@your-company.example
FROM_NAME=Zenwork Workspace
```

For OTP/password reset compatibility, the existing user controller also checks `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS`. They are optional fallback delivery settings and should not be committed.

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | Yes | TiDB/MySQL-compatible SQLAlchemy URL using `mysql+pymysql` |
| `SECRET_KEY` | Yes in production | Signs and verifies JWT access tokens |
| `ALGORITHM` | No | JWT signing algorithm; default `HS256` |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Token lifetime; code default is 525600 minutes |
| `REDIS_URL` | Recommended | Render Redis/Key-Value cache connection |
| Cloudinary variables | Optional | Avatar and media uploads; local `uploads/` fallback is used when absent |
| Brevo variables | Optional | Live transactional email; simulated/logged delivery when absent |

### Local backend

```bash
cd /home/kuldeep/zenwork_app
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp /dev/null .env  # optional; then add the variables above
uvicorn src.main:app --reload --host 127.0.0.1 --port 8000
```

Backend URLs:

- API: `http://127.0.0.1:8000`
- Docs: `http://127.0.0.1:8000/docs`
- Health: `http://127.0.0.1:8000/`

A local database URL can point to a local MySQL-compatible database. TiDB Cloud also requires the connection details and credentials used in `DATABASE_URL`.

### Local frontend

Run the static frontend from the `frontend` directory:

```bash
cd /home/kuldeep/zenwork_app/frontend
python3 -m http.server 5500
```

Open `http://127.0.0.1:5500/login.html` or `http://127.0.0.1:5500/index.html`.

The frontend API base is explicitly configured in `frontend/js/api.js` to point to the production backend. For a fully local backend, change `API_BASE_URL` to `http://127.0.0.1:8000/api/v1` only in the local working copy.

## 5. Deployment & Operations

### Render backend

1. Create or update the FastAPI web service for this repository.
2. Set the start command to:

   ```bash
   uvicorn src.main:app --host 0.0.0.0 --port $PORT
   ```

3. Set environment variables for `DATABASE_URL`, `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REDIS_URL`, Cloudinary, and Brevo as applicable.
4. Push to GitHub `main` for auto-deploy, or deploy manually in Render.
5. Verify `/` and `/docs` after deployment.

### Render frontend

The frontend is deployed as the static service `zenwork_space` at:

`https://zenwork-frontend-1qja.onrender.com`

Deploy the contents of `frontend/`. If Render uses a custom publish directory, set it to `frontend` while keeping the repository root unchanged. Static HTML entry points include `index.html`, `login.html`, and `portal.html`.

### TiDB Cloud

- Configure TiDB SSL/host/port/credentials according to the TiDB connection panel.
- Store the complete SQLAlchemy URL as `DATABASE_URL`, for example: `mysql+pymysql://USER:PASSWORD@HOST:4000/DATABASE`.
- The application uses `pool_pre_ping=True`, an hourly recycle interval, and a bounded overflow pool.
- Startup performs table creation and best-effort schema upgrades for changed task/user columns.

### Render Redis / Keep-Alive

- Create/configure `zenwork-redis` and set `REDIS_URL` on the backend service.
- Redis failures do not take the API down: the cache middleware falls back to process memory and periodically retries Redis.
- Mutating API requests bump the cache version so cached reads refresh after changes.
- Configure UptimeRobot to monitor `https://zenwork-app.onrender.com/` so cold-start frequency is reduced. UptimeRobot does not replace Redis or database monitoring.

### Cloudinary and Brevo

- Configure Cloudinary with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`, or a valid `CLOUDINARY_URL`.
- Configure Brevo with `BREVO_API_KEY`, `FROM_EMAIL`, and `FROM_NAME` for live email delivery.
- Voice/media uploads fall back to local storage when Cloudinary is not configured.

### Troubleshooting

| Symptom | Check |
|---|---|
| Login succeeds but session disappears | Confirm API version matches browser storage; call `logout()` is not being triggered by a `401`; clear stale local storage only if necessary |
| CORS error | Confirm the exact frontend origin is allowlisted and no extra origin layer is being added by a cache/proxy |
| Multiple `Access-Control-Allow-Origin` headers | Redeploy the backend; the cache middleware now merges CORS headers into cached responses rather than letting two header sets survive |
| Organization or dashboard returns stale data | Check Redis connectivity and wait for mutation cache invalidation; hard refresh as a final client check |
| `502`, `503`, or `504` | Use UptimeRobot/Render logs; the frontend performs one retry after a short delay |
| User still sees a re-check-in option after checkout | Reload the app; punch-in UI is locked when both `punch_in` and `punch_out` exist for that day |
| Database connection failures | Verify `DATABASE_URL`, TiDB access/SSL settings, and connection credentials |
| Email not delivered | Verify `BREVO_API_KEY` and sender configuration; review backend logs for Brevo API errors |

### Hard refresh and cache reset

- Desktop: `Ctrl+Shift+R`.
- Mobile: close/reopen the page or use the browser's reload/clear-cached-page control.
- Render/static deployment: add a deployment cache-bust or verify the relevant `css/...?...` and script references after release.
- Authentication troubleshooting can remove `zenwork_token`, `access_token`, `zenwork_user`, and their `sessionStorage` equivalents, but this forces a new login and should be a manual diagnostic step.

## 6. Bug Fixes & Engineering Changelog Summary

- **CORS/cache response correction:** Configured production and local FastAPI CORS origins and normalized cached API responses to avoid duplicate origin headers.
- **One check-in per day:** UI and workflow now detect a record containing both `punch_in` and `punch_out` and lock it to `Shift Completed` / `Checked out for today` until the next day.
- **Cross-tab auth persistence:** Standardized `setAuthToken`, `getAuthToken`, and `logout`; JWT state now remains synchronized across tabs and browser restarts until explicit logout.
- **Invalid dashboard fallback removed:** Replaced invalid `/users/` fallback calls with `/users/org-tree` for organization/team recovery.
- **Transient cold-start fetch handling:** Added a single client retry with a short delay for network exceptions and `502`/`503`/`504` responses.
- **Cache resilience:** Added Redis caching with process-memory fallback, authorization-aware cache keys, mutation invalidation, and route-specific TTLs.
- **Live presence data:** Dashboard presence and team status use live attendance data with organization-hierarchy fallback.

For route-level technical details, request/response surfaces, runtime behavior, and operations notes, see [DOCUMENTATION.md](DOCUMENTATION.md).
