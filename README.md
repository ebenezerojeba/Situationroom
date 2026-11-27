# APC Lagos Election Operations and Situation Room

**Centralised Election Monitoring, Field Reporting and Operational Intelligence.**

This is a full-stack MERN platform for election-day administrative monitoring across Lagos State's 20 Local Government Areas. It covers:

- Polling-unit reporting coverage
- Field agent deployment and check-in
- Structured field reports
- Incident documentation and assignment
- Report verification with a full audit trail
- Executive analytics
- Situation reports in PDF and CSV

> **Real INEC polling units.** The platform ships with the INEC list for the *Mock Accreditation & Result Upload Exercise using BVAS* (Lagos, 28 Nov 2026): **245 wards and 488 polling units** with their INEC delimitation codes, loaded automatically on start. See [backend/data/inec-mock-bvas-data-quality.md](backend/data/inec-mock-bvas-data-quality.md) for the two source rows that were excluded and the ward-name variants that were resolved.
>
> **Monitor report sheet.** Field reports follow the *Polling Units Monitor's Report Sheet* (INEC officials' arrival and number, APC agent present, BVAS performance, challenges, transmission, voting smoothness, voters present, observations). Pre-filled printable sheets — one page per polling unit — can be printed per ward (Ward Management), per LGA (LGA Management) or blank (Polling Unit Directory); observers can print their own.

> **Demonstration environment.** With `DEMO_MODE=true` the platform runs on clearly labelled, simulated data. Every page shows a **DEMONSTRATION ENVIRONMENT** label, and demo records are tagged `DEMO`. Generated reports carry a demonstration-data notice. No real party officials, members or operational records are represented.

---

## Contents

1. [Architecture](#architecture)
2. [Quick start (local)](#quick-start-local)
3. [Demonstration accounts and script](#demonstration-accounts-and-script)
4. [Data integrity rules](#data-integrity-rules)
5. [Database setup (MongoDB Atlas)](#database-setup-mongodb-atlas)
6. [Importing real datasets](#importing-real-datasets)
7. [Roles and permissions](#roles-and-permissions)
8. [Security](#security)
9. [Testing](#testing)
10. [Deployment (Render + Vercel)](#deployment)
11. [Branding and the official logo](#branding-and-the-official-logo)
12. [Project structure](#project-structure)

API reference: [docs/API.md](docs/API.md)

---

## Architecture

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite 6, Tailwind CSS 4, React Router, Recharts, Lucide React, Leaflet / React Leaflet, Socket.IO client |
| Backend | Node.js (≥ 20), Express, Mongoose, Socket.IO, JWT, bcrypt (`bcryptjs`), Zod validation, Helmet, CORS, rate limiting |
| Exports | PDFKit (situation reports, analytics), CSV (all registers), CSV/XLSX import (ExcelJS, csv-parse) |
| Database | MongoDB Atlas |
| Hosting | Vercel (frontend), Render (API) |

Every dashboard, analytics and report figure comes from a MongoDB aggregation at request time; no statistics are hard-coded. Real-time updates are pushed over Socket.IO:

- `report:new`, `report:updated`
- `incident:new`, `incident:updated`
- `pu:status`
- `agent:checkin`
- `stats:changed`
- `notification:new`
- `activity`

Clients refetch affected views automatically. Broadcasts are scoped: LGA and ward coordinators only receive events for their own area, and field observers receive no operational broadcasts.

---

## Quick start (local)

Requirements: Node.js 20 or later and npm.

```bash
# 1. Install
npm run install:all

# 2. Configure the API
cp backend/.env.example backend/.env
#   For an instant local demo, set MONGODB_URI=memory (in-memory MongoDB, auto-seeded, not persisted)
#   or paste a MongoDB Atlas connection string. Set JWT_SECRET to 32+ random characters:
#   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 3. Configure the web app
cp frontend/.env.example frontend/.env

# 4. Seed demonstration data (Atlas only; the in-memory database seeds itself)
npm run seed

# 5. Run (two terminals)
npm run dev:api      # http://localhost:5000
npm run dev:web      # http://localhost:5173
```

To reset demonstration data, use either of these:

- `npm run seed:reset`
- **System Settings → Demonstration → Reset** (Super Admin only)

A reset removes only demonstration records. The statutory LGAs and any imported, non-demo records are kept.

---

## Demonstration accounts and script

All accounts use the password **`Demo@2026!`**. In demo mode, the sign-in page also offers one-click access.

| Role | Email |
|---|---|
| Super Admin | `superadmin@demo.situationroom.ng` |
| State Admin | `stateadmin@demo.situationroom.ng` |
| LGA Coordinator (Ikeja) | `lga.ikeja@demo.situationroom.ng` |
| Ward Coordinator (Ikeja Ward 01) | `ward.ikeja@demo.situationroom.ng` |
| Field Observer (assigned `DEMO-IKJ-W01-PU001`) | `observer@demo.situationroom.ng` |
| Verification Officer | `verifier@demo.situationroom.ng` |
| Viewer | `viewer@demo.situationroom.ng` |

The seeded dataset contains:

- 20 statutory LGAs
- About 78 demonstration wards and about 436 demonstration polling units
- About 500 fictional agents
- About 255 simulated reports, in a mix of statuses and including amendments
- 38 simulated incidents
- Verification records
- Notifications

The demo observer's polling unit is deliberately left without a report or incident, so the live demonstration starts from a clean state.

### Recommended presentation sequence

1. **Super Admin → Executive Overview.** Show the coverage hero, KPI cards, charts A–F, recent reports and incidents, and the activity timeline.
2. **LGA Management.** Show all 20 LGAs with ward-level drill-down.
3. **Polling Unit Directory.** Filter by LGA, ward and status, and search by code.
4. In a second browser window or on a phone, sign in as the **Field Observer**:
   1. Check in.
   2. Complete the report and **Save draft**.
   3. **Submit final report**.
5. Back on the **Executive Overview**, the counters, charts and coverage update live and a notification toast appears.
6. Sign in as the **Verification Officer → Verification Centre**:
   1. Open the report.
   2. Start verification.
   3. Complete the checklist and add notes.
   4. Approve.
7. As **Super Admin → Incident Management → Document incident**, choose an Ikeja polling unit and assign the **Ikeja LGA Coordinator**. A coordinator signed in elsewhere is notified instantly, and can then resolve the incident with resolution notes.
8. Open **Analytics** to see the changes reflected, then **Situation Reports → Generate** and download the PDF.
9. Sign in as the **Viewer** to demonstrate read-only access.

---

## Data integrity rules

The platform follows these rules throughout:

- **No invented records.** The 20 statutory LGAs are built in, with their INEC codes (`24-01` … `24-20`).
  - Wards and polling units come from the INEC mock-BVAS list (`backend/data/`). Rows that conflicted in the source were excluded, not guessed.
  - Further wards and polling units must be imported from verified datasets.
  - Agents, reports and incidents in demo mode are simulated and tagged `DEMO`.
- **No invented coordinates.**
  - LGA markers on the map use approximate LGA reference points, labelled as approximate.
  - Polling units appear on the map only when their coordinates are marked verified. All others are listed in the searchable directory.
- **Original submissions are preserved.**
  - On final submission a report's content is snapshotted into `original`.
  - Corrections are recorded as **amendments** (who, when, reason, field-level before/after) and return the report to review. The original is never overwritten.
- **Duplicate prevention.**
  - A partial unique index allows one final report per observer, polling unit and event.
  - A client-generated `clientSubmissionId` makes retried submissions idempotent.
  - The UI requires confirmation before final submission.
- **Verified vs unverified data.** Report statuses are Submitted, Awaiting Review, Under Verification, Verified and Rejected. Verified and unverified figures are shown separately everywhere, and unverified reports carry a notice.
- **Incidents are observations, not facts.** Incidents default to *Unconfirmed observation*. Only administrators or the assigned supervisor can mark them *Confirmed* or *Not substantiated*.
- **Membership data is isolated.**
  - Party membership records live in a separate, restricted collection that is never joined into operational data.
  - Only Super Admins can view them. Phone numbers are masked, and every view or reveal is audited.
  - No membership records are seeded.

---

## Database setup (MongoDB Atlas)

1. Create an Atlas project and an **M0 or larger** cluster. MongoDB 5.0 or later is required for `$dateTrunc`.
2. **Database Access:** create a user with `readWrite` on the application database only.
3. **Network Access:**
   - Add Render's outbound IPs for production.
   - Add your own IP for local seeding.
   - Avoid `0.0.0.0/0` for production data.
4. Copy the connection string into `MONGODB_URI`, including a database name, for example:

   ```
   mongodb+srv://user:pass@cluster.mongodb.net/apc_lagos_situation_room?retryWrites=true&w=majority
   ```

5. Run `npm run seed` for demo data. For production, run `node src/seeders/run.js --geography` from `/backend`, which loads the 20 LGAs and the INEC wards and polling units. (The server also loads them automatically on start.)

Mongoose creates all indexes on startup, including:

- Unique references
- One-final-report partial index
- Status and event compound indexes
- Audit log time index

### Collections

`users`, `lgas`, `wards`, `pollingunits`, `agents`, `electionevents`, `fieldreports`, `incidents`, `verificationrecords`, `notifications`, `auditlogs`, `situationreports`, `partymembershiprecords`, plus `settings` and `counters` (reference-number sequences).

The hierarchy is enforced by references: **Lagos State → LGA → Ward → Polling Unit**.

---

## Importing real datasets

Go to **System Settings → Data imports**. This tab is visible to Super Admins and State Admins; the membership import is Super Admin only.

1. Choose the dataset type:
   - LGA records
   - Ward records
   - Polling-unit records
   - Authorised field agents
   - Party membership register (restricted)
2. Download the CSV template, or use your own `.csv` or `.xlsx` file. Headers are matched flexibly; for example, `PU Code`, `Polling Unit Code` and `delimitation` are all accepted.
3. Select **Validate & preview**. Every row is checked for required fields, a valid hierarchy, coordinates within Lagos bounds, and duplicates (both within the file and against the database). **Nothing is saved at this stage.**
4. Select **Import valid rows**. Only valid, non-duplicate rows are inserted, tagged with an import batch ID, and audited.

Import in this order: wards, then polling units, then agents. Create observer logins from each agent's record (**Field Agents → agent → Create login**).

---

## Roles and permissions

Permissions are defined in [`backend/src/config/roles.js`](backend/src/config/roles.js) and enforced by the `requirePermission` middleware on every route. Data scoping is applied in the controllers.

| Capability | Super Admin | State Admin | LGA Coord. | Ward Coord. | Field Observer | Verification Officer | Viewer |
|---|---|---|---|---|---|---|---|
| Executive dashboard, map, analytics | ✔ | ✔ | own LGA | own ward | — | ✔ | ✔ |
| Manage LGAs, wards and PUs; import data | ✔ | ✔ | — | — | — | — | — |
| View and register field agents | ✔ | ✔ | own LGA | view (own ward) | — | — | — |
| Submit reports for assigned PU | — | — | — | — | ✔ | — | — |
| Verify reports | ✔ | ✔ | — | — | — | ✔ | — |
| Document incidents | ✔ | ✔ | own LGA | own ward | assigned PU | — | — |
| Manage / assign incidents | ✔ | ✔ | own LGA | own ward (manage) | — | — | — |
| Generate situation reports | ✔ | ✔ | own LGA | — | — | — | — |
| Users and audit logs | ✔ | ✔ (not Super Admins) | — | — | — | — | — |
| System settings, demo reset, membership register | ✔ | view settings | — | — | — | — | — |

Assigned supervisors can always update incidents assigned to them.

---

## Security

- **Authentication:** JWT bearer tokens, checked on every request against an active user. Passwords are hashed with bcrypt (cost 12 by default). Hashes are never selected or serialised.
- **Rate limiting:**
  - 600 requests per minute per IP on the API.
  - 10 failed sign-ins per 15 minutes; successful sign-ins do not count.
- **Headers and CORS:** Helmet sets secure HTTP headers. CORS is restricted to `CLIENT_URL`, which may be a comma-separated list.
- **Validation and errors:**
  - Every write payload is validated with Zod.
  - Mongo cast and duplicate errors are mapped to clean 4xx responses.
  - Stack traces are never returned in production.
- **Environment:** variables are validated at startup, and the server refuses to boot with a missing or weak `JWT_SECRET`.
- **Data protection:**
  - Agent contact details are redacted for roles without `agents:contact`.
  - CSV exports neutralise spreadsheet-formula injection.
- **Auditing:** sign-ins, failed sign-ins, submissions, amendments, verification decisions, incident changes, exports, imports, settings changes and membership access are all logged with actor, role, IP and time.
- **Secrets:** `.env` files are git-ignored. Only `.env.example` files are committed.

---

## Testing

| Suite | Command | What it covers |
|---|---|---|
| API acceptance (76 checks) | `npm run test:e2e` with the API running in demo mode | All 15 workflow steps, real-time socket events, RBAC denials, duplicate prevention, amendments, PDF/CSV exports and data-scoping checks. Resets demo data first; set `SKIP_RESET=true` to skip. |
| Production build | `npm run build` | Builds the frontend. |

---

## Deployment

### API on Render

1. Push the repository to GitHub.
2. In Render, choose **New → Blueprint** and select the repo. [`render.yaml`](render.yaml) defines the service, with `rootDir: backend` and health check `/api/health`.
3. Set these secret environment variables:
   - `MONGODB_URI`: your Atlas URI.
   - `JWT_SECRET`: 48 or more random bytes, hex-encoded.
   - `CLIENT_URL`: your Vercel URL, for example `https://apc-lagos-sr.vercel.app`.
4. Set `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_PASSWORD` (12+ characters). On start, the server creates this first Super Admin if no account with that email exists; it never modifies an existing account. Change the password after first sign-in, then create other users from User Management.
5. Set `DEMO_MODE=false` for live operations (the INEC wards and polling units load automatically).
5. Socket.IO works over Render's WebSocket support with no extra configuration.

### Frontend on Vercel

1. **New Project** → import the repo → set **Root Directory** to `frontend`. Vercel detects Vite.
2. Set these environment variables:
   - `VITE_API_URL=https://<render-service>.onrender.com/api`
   - `VITE_SOCKET_URL=https://<render-service>.onrender.com`
   - `VITE_APP_NAME=APC Lagos Election Situation Room`
3. [`frontend/vercel.json`](frontend/vercel.json) rewrites all routes to `index.html` for client-side routing.

### Keeping the API warm, and CI

- [`.github/workflows/keep-alive.yml`](.github/workflows/keep-alive.yml) pings `/api/health` every 10 minutes so the Render free instance does not sleep. If Render assigns a different URL, set the repository variable `API_HEALTH_URL`. One always-on free service uses about 730 of Render's 750 free monthly hours.
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs the full acceptance test against an in-memory database and builds the frontend on every push.

---

## Branding and the official logo

The interface uses an APC Lagos institutional palette: APC green primary, a dark-green sidebar, gold accents and charcoal type on white.

**No official logo is bundled or recreated.** To use it, place the party-supplied file in both locations below. Until then, a plain "APC LAGOS" text wordmark is shown.

| Location | File | Used for |
|---|---|---|
| `frontend/src/assets/brand/` | `apc-logo.png` (or `.svg`) | Web app; loaded automatically |
| `backend/src/assets/brand/` | `apc-logo.png` | Embedded in PDF situation reports |

---

## Project structure

```
/backend
  /src
    /config        env validation, DB connection, roles & permissions, constants
    /controllers   auth, meta/settings, geo, agents, reports, verification, incidents,
                   dashboard/analytics/audit, situation reports, users, imports, admin
    /middleware    authentication, permission checks, area scoping, validation, errors
    /models        13 domain collections + settings + counters
    /routes        REST routes with per-route permissions
    /services      statistics aggregations, snapshot builder, PDF renderer, importer, audit, notifications
    /sockets       authenticated Socket.IO with scoped rooms
    /seeders       statutory LGAs, demo accounts, demonstration dataset, reset command
    /utils         HTTP helpers, CSV, reference-number generation
    /validators    Zod request schemas
  /tests/e2e.js    acceptance test
/frontend
  /src
    /components    UI kit, charts, forms (report, incident, agent, amendment), detail panels
    /context       auth, app state (events, socket, notifications, toasts)
    /hooks         data fetching with live refresh, geography options
    /layouts       command-centre shell, mobile field shell
    /pages         15 navigation sections + detail views + field portal
    /services      API client and file downloads
    /utils         formatting and status vocabularies
/docs/API.md       API reference
render.yaml        Render blueprint
```
