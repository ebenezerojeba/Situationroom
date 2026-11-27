# API Reference

Base URL: `{API_HOST}/api`

All endpoints except `/health`, `/auth/login` and `/auth/demo-accounts` require an `Authorization: Bearer <JWT>` header.

**Errors** use this shape:

```json
{ "error": { "message": "...", "details": [{ "field": "...", "message": "..." }] } }
```

| Status | Meaning |
|---|---|
| 400 | Validation error |
| 401 | Unauthenticated |
| 403 | Not authorised, or outside your area |
| 404 | Not found |
| 409 | Conflict or duplicate |
| 429 | Rate limited |

**Pagination.** List endpoints accept `page` (default 1) and `limit` (default 25, max 200). They return:

```json
{ "items": [], "total": 0, "page": 1, "limit": 25, "pages": 1 }
```

**Election event.** Most read endpoints accept `event=<electionEventId>`. If it is omitted, the configured default event is used.

**Scoping.** Results for LGA and ward coordinators are automatically restricted to their assigned area.

---

## Authentication

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | `/auth/login` | public (rate limited) | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | any | Current profile with `permissions[]` |
| PUT | `/auth/password` | any | `{ currentPassword, newPassword }` |
| GET | `/auth/demo-accounts` | public | Demo accounts. Returns accounts only when `DEMO_MODE=true`. |
| GET | `/health` | public | API and database status |

## Metadata, events and settings

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/meta` | any | Roles, vocabularies, election events, active event, settings, demo flag |
| POST | `/events` | events:manage | Create an election event: `{ name, type, date, status, description }` |
| PATCH | `/events/:id` | events:manage | Update an election event |
| GET | `/settings` | settings:view | Current settings |
| PUT | `/settings` | settings:manage | Update settings (see fields below) |
| GET | `/notifications` | any | Own notifications (`?unread=true`) and unread count |
| PATCH | `/notifications/:id/read` | any | Mark one as read |
| POST | `/notifications/read-all` | any | Mark all as read |

`PUT /settings` accepts:

- `activeElectionEvent`
- `situationRoomTitle`
- `notifyOnNewReport`
- `requireVerificationChecklist`
- `operationalNotice`

## Dashboard and analytics

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/dashboard/overview` | dashboard:view | Executive overview (see below) |
| GET | `/analytics` | analytics:view | Analytics (see below) |
| GET | `/analytics/export.csv` | analytics:view | `dataset=lga\|ward\|timeline\|incidents` |
| GET | `/analytics/export.pdf` | analytics:view | Branded PDF of the current analytics snapshot |
| GET | `/map` | dashboard:view | LGA reference points with coverage, and polling units with **verified** coordinates only |
| GET | `/audit-logs` | audit:view | Filters: `action`, `entityType`, `actor`, `q`, `from`, `to` |

`GET /dashboard/overview` returns:

- KPIs
- Coverage by LGA (or by ward, for scoped users)
- Reports over time
- Incident breakdown
- Check-in statistics
- Recent reports and incidents
- Activity timeline
- Administrative updates

`GET /analytics` accepts `from`, `to` (ISO dates) and `lga` (to get the ward breakdown). It returns:

- `stats`
- `byLga`, `byWard`
- `overTime`
- `incidents`
- `checkins`
- `outstandingReports`

## Geography

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/lgas` | dashboard:view | 20 LGAs with ward counts and per-event statistics |
| GET | `/lgas/:id` | dashboard:view | LGA with ward-level coverage |
| PATCH | `/lgas/:id` | geo:manage | `{ referencePoint: { lat, lng, source } }` |
| GET | `/wards` | geo:view | Filters: `lga`, `q` |
| GET | `/wards/:id` | dashboard:view | Ward with polling units and their reporting status |
| POST | `/wards` | geo:manage | `{ name, code, lga }` |
| PATCH | `/wards/:id` | geo:manage | Update a ward |
| DELETE | `/wards/:id` | geo:manage | Only if the ward has no polling units |
| GET | `/polling-units` | dashboard:view | Directory (see below) |
| GET | `/polling-units/export.csv` | dashboard:view | Directory as CSV, same filters |
| GET | `/polling-units/:id` | geo:view | Detail with status, reports, incidents and agents |
| POST | `/polling-units` | geo:manage | `{ name, code, ward, address, location: { lat, lng, verified } }` |
| PATCH | `/polling-units/:id` | geo:manage | Update a polling unit |
| DELETE | `/polling-units/:id` | geo:manage | Only if the unit has no reports or incidents |

`GET /polling-units` filters:

- `lga`, `ward`
- `q` (code, name or address)
- `status`: `verified`, `awaiting_verification`, `no_report` or `incident`

The response includes a status `summary` across the whole filtered set.

**Polling-unit status rules**, in order of precedence:

1. `incident`: the unit has an open incident.
2. `verified`: the unit has a verified report.
3. `awaiting_verification`: the unit has a pending report.
4. `no_report`: none of the above.

## Field agents

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/agents` | agents:view | Filters: `lga`, `ward`, `status`, `type`, `checkedIn`, `q`. Contact details are redacted for roles without `agents:contact`. |
| GET | `/agents/export.csv` | agents:view | Agent register as CSV |
| GET | `/agents/:id` | agents:view | Agent with submission history |
| POST | `/agents` | agents:manage | Register an agent (see below) |
| PATCH | `/agents/:id` | agents:manage | Update; the hierarchy is re-validated |
| PATCH | `/agents/:id/status` | agents:manage | `{ status: active\|inactive }`. Also updates the linked login. |
| GET | `/observer/me` | reports:own | Observer's own assignment, check-in and submissions |
| POST | `/observer/checkin` | reports:own | Check in for the event. Idempotent. |

`POST /agents` body:

```json
{ "fullName": "", "type": "observer|supervisor", "lga": "", "ward": "", "pollingUnit": "",
  "phone": "", "email": "", "agentRef": "optional" }
```

## Field reports

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/reports` | reports:view or reports:own | Filters below. Observers see only their own. |
| GET | `/reports/export.csv` | reports:view | Reports as CSV |
| GET | `/reports/:id` | reports:view or own | Includes `original`, `amendments` and `verificationRecords` |
| POST | `/reports` | reports:submit | Create a draft or submit (see below) |
| PATCH | `/reports/:id` | reports:submit | Edit your own draft, or submit it with `action: "submit"` |
| POST | `/reports/:id/amendments` | reports:amend | `{ reason, ...changedFields }`. Records the correction and returns the report to `awaiting_review`. |

`GET /reports` filters: `lga`, `ward`, `status`, `verified=true|false`, `q` (reference), `from`, `to`.

`POST /reports` body:

```json
{ "pollingUnit": "", "action": "draft|submit", "clientSubmissionId": "", "arrivalTime": "",
  "accreditationStatus": "", "votingStatus": "", "materialsStatus": "", "materialsNotes": "",
  "observations": "", "comments": "" }
```

- Observers may only report on their assigned polling unit.
- On submission, the content is snapshotted into `original`.
- Returns **409** if a final report already exists for that observer, polling unit and event.
- A repeated `clientSubmissionId` returns the existing report with `duplicate: true`.

Vocabularies:

| Field | Values |
|---|---|
| `accreditationStatus`, `votingStatus` | `commenced_on_time`, `commenced_late`, `not_commenced`, `not_observed` |
| `materialsStatus` | `complete`, `partial`, `not_available`, `not_observed` |

## Verification centre

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/verification/queue` | reports:verify | `bucket=pending\|mine\|verified\|rejected`. Returns status `counts`. |
| GET | `/verification/reports/:id` | reports:verify | Workspace (see below) |
| POST | `/verification/reports/:id/start` | reports:verify | Moves the report to `under_verification` and locks it to the reviewer |
| POST | `/verification/reports/:id/notes` | reports:verify | `{ notes }` |
| POST | `/verification/reports/:id/decision` | reports:verify | Approve or reject (see below) |

The workspace returns:

- The report, including the original and amendments
- Verification records
- Other reports from the same polling unit
- Incidents at the polling unit
- Automated checks

`POST /verification/reports/:id/decision` body:

```json
{ "decision": "verify|reject", "notes": "",
  "checks": { "pollingUnitMatches": true, "observerAssigned": true, "timestampsConsistent": true, "corroborated": false } }
```

When the checklist setting is on, the first three checks are required to approve. The observer is notified of the decision.

## Incidents

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/incidents` | incidents:view | Filters below |
| GET | `/incidents/export.csv` | reports:view | Incidents as CSV |
| GET | `/incidents/supervisors?pollingUnit=` | incidents:assign | Supervisors authorised for that polling unit: State Admins, the LGA coordinator and the ward coordinator |
| GET | `/incidents/:id` | incidents:view | Includes full `history` |
| POST | `/incidents` | incidents:create | Create (see below) |
| PATCH | `/incidents/:id/assign` | incidents:assign | `{ assignedSupervisor, note }`. Notifies the supervisor. |
| PATCH | `/incidents/:id/status` | incidents:manage, or the assigned supervisor | `{ status, note, resolutionNotes }`. Resolving requires notes. |
| POST | `/incidents/:id/notes` | incidents:manage, or the assigned supervisor | `{ note, confirmation?, priority? }` |

`GET /incidents` filters: `lga`, `ward`, `status` (or `open_all`), `priority`, `category`, `assignedToMe`, `q`, `from`, `to`.

`POST /incidents` body:

```json
{ "pollingUnit": "", "category": "", "title": "", "description": "", "priority": "", "assignedSupervisor": "optional" }
```

Vocabularies:

| Field | Values |
|---|---|
| `category` | `missing_materials`, `administrative_delay`, `technical_difficulty`, `accessibility_issue`, `pu_interruption`, `other` |
| `status` | `open`, `under_review`, `assigned`, `resolved`, `closed` |
| `priority` | `low`, `medium`, `high`, `critical` |
| `confirmation` | `unconfirmed` (default), `confirmed`, `not_substantiated` |

## Situation reports

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/situation-reports` | sitreps:view | List |
| POST | `/situation-reports` | sitreps:generate | `{ electionEvent?, title?, lga?, periodStart?, periodEnd? }`. Stores an immutable snapshot and executive summary. |
| GET | `/situation-reports/:id` | sitreps:view | Full snapshot |
| GET | `/situation-reports/:id/pdf` | sitreps:view | Branded A4 PDF (`?inline=1` to view in the browser) |
| GET | `/situation-reports/:id/csv` | sitreps:view | CSV export |

## Users

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/users` | users:view | Filters: `role`, `status`, `q` |
| POST | `/users` | users:manage | Create a user (see below) |
| PATCH | `/users/:id` | users:manage | `{ name, role, phone, assignedLga, assignedWard }` |
| PATCH | `/users/:id/status` | users:manage | You cannot deactivate yourself |
| POST | `/users/:id/reset-password` | users:manage | `{ password }` |

`POST /users` body:

```json
{ "name": "", "email": "", "password": "", "role": "", "assignedLga": "", "assignedWard": "", "agent": "" }
```

Assignment requirements by role:

| Role | Required field |
|---|---|
| LGA coordinator | `assignedLga` |
| Ward coordinator | `assignedWard` |
| Field observer | `agent`, which must be an agent with a polling unit and no existing login |

State Admins cannot create or modify Super Admin accounts.

## Imports and the membership register

| Method | Path | Permission | Description |
|---|---|---|---|
| GET | `/imports/:type/template` | geo:import / membership:import | CSV template |
| POST | `/imports/:type?dryRun=true\|false` | geo:import / membership:import | Multipart upload (see below) |
| GET | `/membership` | membership:view | Restricted register. Phone numbers are masked. Every call is audited. |
| GET | `/membership/:id` | membership:view | Reveal a full record. Audited. |

`:type` is one of `lgas`, `wards`, `polling-units`, `agents` or `membership`.

The upload takes a `file` field containing a `.csv` or `.xlsx`, up to 10 MB and 20,000 rows. The response includes the counts `total`, `valid`, `invalid` and `duplicates`, plus row-level errors.

- A dry run (`dryRun=true`) never writes anything.
- A commit (`dryRun=false`) inserts valid, non-duplicate rows only.

## Administration

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | `/admin/demo/reset` | demo:reset | Demo mode only. Reseeds demonstration data and signs all sessions out. |

---

## Socket.IO events

Connect with `io(SOCKET_URL, { auth: { token } })`.

| Event | Payload | Recipients |
|---|---|---|
| `connected` | `{ at }` | The connecting user |
| `report:new` | Populated report | State-wide roles, plus coordinators for that area |
| `report:updated` | Populated report | Same as above |
| `pu:status` | `{ pollingUnit, status, reports, verifiedReports, openIncidents, lastReportAt }` | Same as above |
| `incident:new` / `incident:updated` | Populated incident | Same as above |
| `agent:checkin` | `{ agentRef, fullName, lga, at }` | Same as above |
| `stats:changed` | `{ reason }` | Same as above. Clients refetch aggregates. |
| `activity` | `{ type, at, text, link }` | Same as above |
| `notification:new` | Notification | The target user |
| `settings:changed` | `{}` | State-wide roles |
| `system:reset` | `{ at }` | Everyone. Clients sign out. |
