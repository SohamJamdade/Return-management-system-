# ReturnDesk

A returns desk for a small online store. Agents raise return requests against an order, then work each one through a fixed lifecycle: review it, approve or reject it, choose a resolution (refund, replacement or store credit), leave notes, and close it out.

- **Live app:** `<ADD DEPLOYED URL HERE>`
- **Repository:** https://github.com/SohamJamdade/Return-management-system-
- **Time spent:** roughly `<N>` hours

> Built as a 24-hour take-home. The business rules are enforced on the server (and, where possible, in PostgreSQL itself), not just hidden in the UI.

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router), React, Tailwind CSS |
| Backend | Next.js route handlers (Node.js) |
| Database | PostgreSQL |
| Query layer | Raw SQL via `pg` (node-postgres), parameterized queries |
| Validation | Zod |
| Language | TypeScript |

---

## Setup (from a clean machine)

### Prerequisites

- Node.js 20 or newer
- PostgreSQL 14 or newer, running locally, in Docker, or hosted (Neon, Supabase, Render)

### 1. Clone and install

```bash
git clone https://github.com/SohamJamdade/Return-management-system-.git
cd Return-management-system-
npm install
```

### 2. Create a database

Local Postgres:

```bash
createdb returndesk
```

Or with Docker:

```bash
docker run --name returndesk-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=returndesk -p 5432:5432 -d postgres:16
```

### 3. Configure environment variables

```bash
cp .env.example .env
```

Then edit `.env` and set `DATABASE_URL` (see `.env.example`). It is the only variable required.

### 4. Create the tables

```bash
npm run db:init
```

This runs `db/schema.sql`: enums, tables, constraints, indexes and the reference-number sequence. It is safe to run more than once.

### 5. Load the seed data

```bash
npm run db:seed
```

> **Warning:** the seed script **truncates** `return_requests` and `request_notes` before inserting. Never run it against a database holding data you want to keep.

It inserts 35 requests spread across every status and every reason, with notes on about two thirds of them. The seed script also applies the schema itself, so on a brand-new database `npm run db:seed` alone is enough.

### 6. Run it

```bash
npm run dev      # development, http://localhost:3000
# or
npm run build && npm start
```

---

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run db:init` | Apply `db/schema.sql` |
| `npm run db:seed` | Apply the schema, wipe the tables, insert 35 sample requests |

---

## Project layout

```
db/schema.sql                       Enums, tables, CHECK constraints, indexes
scripts/init-db.ts                  Applies the schema
scripts/seed.ts                     Seed data (35 requests, notes)
src/lib/domain.ts                   Statuses, reasons, resolutions, state machine rules
src/lib/validation.ts               Zod schemas for create / update / transition / note
src/lib/api-response.ts             ok() and fail() response helpers
src/lib/db.ts                       pg connection pool
src/lib/ui-helpers.ts               Labels and colours for badges
src/app/api/requests/...            Route handlers
src/app/page.tsx                    Request list (search, filter, sort, paging, create)
src/app/requests/[id]/page.tsx      Request detail (actions, edit, notes, remove)
```

`src/lib/domain.ts` is the single source of truth for the lifecycle. The API routes use it to enforce the rules, and the UI imports the same functions to decide which buttons to show, so the two cannot drift apart.

---

## Business rules and where they are enforced

| Rule | API enforcement | Database enforcement |
|---|---|---|
| **1. Status flow** `Open → In Review → Approved → Completed`, `In Review → Rejected`. Rejected and Completed are final. | `canTransition()` in `domain.ts`, checked in `POST /api/requests/:id/transition`. Illegal moves return `422 ILLEGAL_STATUS_TRANSITION` with the allowed targets. | n/a |
| **2. Approval needs a resolution** Refund needs an amount greater than 0; other resolutions must have no amount. | Zod `superRefine` in `transitionRequestSchema`. | `chk_approval_resolution` and `chk_refund_amount` CHECK constraints. |
| **3. One live request per item** One non-closed request per order and item. | A pre-check in `POST /api/requests` returns a friendly message. A unique-violation (`23505`) handler covers races. Both return `409 DUPLICATE_LIVE_REQUEST`. | Partial unique index on `(LOWER(order_id), LOWER(item_sku))` where status is not Rejected/Completed and the row is not soft-deleted. |
| **4. Locked once decided** No edits to customer or item details once Approved, Rejected or Completed. Notes still allowed. | `canEditDetails()` checked in `PATCH`. Returns `409 REQUEST_LOCKED`. The notes endpoint has no status check. | n/a |
| **5. Removal** Only Open or Rejected requests can be removed, and the record is kept. | `canRemoveRequest()` checked in `DELETE`. Others return `409 REMOVAL_FORBIDDEN`. | Soft delete via `deleted_at`. Every read filters `deleted_at IS NULL`, so a removed request returns 404. |

---

## API

All responses use one of two shapes.

Success:

```json
{ "data": { }, "meta": { "page": 1, "limit": 10, "total": 35, "totalPages": 4 } }
```

(`meta` appears on list responses only.)

Error:

```json
{ "error": { "code": "ILLEGAL_STATUS_TRANSITION", "message": "Cannot transition from OPEN to COMPLETED.", "details": { } } }
```

### Endpoints

| Method | Path | Purpose | Success | Errors |
|---|---|---|---|---|
| GET | `/api/requests` | List with search, filter, sort, paging | 200 | 400 |
| POST | `/api/requests` | Raise a request. The reference (`RET-1001`...) is generated by the database. | 201 | 400, 409 |
| GET | `/api/requests/:id` | One request with all notes, oldest first | 200 | 400, 404 |
| PATCH | `/api/requests/:id` | Edit details (Open or In Review only) | 200 | 400, 404, 409 |
| POST | `/api/requests/:id/transition` | Move through the lifecycle | 200 | 400, 404, 422 |
| DELETE | `/api/requests/:id` | Remove from the desk (soft delete) | 200 | 400, 404, 409 |
| POST | `/api/requests/:id/notes` | Append a note (any status). There is no edit or delete endpoint for notes. | 201 | 400, 404 |

### List query parameters

| Param | Meaning | Default |
|---|---|---|
| `q` | Case-insensitive search across reference, customer name, customer email, order ID | none |
| `status` | `OPEN`, `IN_REVIEW`, `APPROVED`, `REJECTED`, `COMPLETED` | all |
| `reason` | `DAMAGED`, `WRONG_ITEM`, `SIZE_ISSUE`, `NOT_AS_DESCRIBED`, `CHANGED_MIND` | all |
| `sortBy` | `created_at`, `updated_at`, `reference_code`, `customer_name`, `status` | `created_at` |
| `sortOrder` | `asc` or `desc` | `desc` |
| `page` | 1-based page number | 1 |
| `limit` | Page size, 1 to 50 | 10 |

All of these combine, and all of the work (WHERE, ORDER BY, LIMIT/OFFSET, COUNT) happens in SQL. Sort columns come from a whitelist and every value is passed as a bound parameter.

### Transition body

```json
{ "to_status": "APPROVED", "resolution": "REFUND", "refund_amount": 1499.00 }
```

`resolution` and `refund_amount` are only valid when `to_status` is `APPROVED`.

### Error codes

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad body on create, update or note |
| 400 | `INVALID_ID` | `:id` is not a UUID |
| 400 | `INVALID_FILTER` / `INVALID_SORT` | Bad query parameter on the list |
| 404 | `NOT_FOUND` | Missing or removed request |
| 409 | `DUPLICATE_LIVE_REQUEST` | Rule 3 |
| 409 | `REQUEST_LOCKED` | Rule 4 |
| 409 | `REMOVAL_FORBIDDEN` | Rule 5 |
| 422 | `INVALID_TRANSITION_PAYLOAD` | Transition body fails validation (Rule 2) |
| 422 | `ILLEGAL_STATUS_TRANSITION` | Rule 1 |
| 500 | `INTERNAL_ERROR` | Unexpected failure (logged server-side) |

---

## Design decisions

- **Next.js route handlers instead of a separate Express service.** One deployable, one repo, and the domain rules in `src/lib` are shared by the API and the UI.
- **Raw SQL with `pg` instead of an ORM.** The interesting parts of this problem are a partial unique index, CHECK constraints and a dynamic filter/sort/page query. Writing the SQL directly keeps those visible and easy to reason about, with no code-generation step.
- **Constraints live in the database as well as the code.** The API gives good error messages, and the database is the last line of defence, so bad state cannot be written even by a buggy code path or a direct SQL session.
- **A separate `/transition` endpoint instead of letting `PATCH` change `status`.** Lifecycle moves have their own rules (legal edges, resolution, refund amount). Keeping them apart from "edit the details" makes each endpoint small and each rule easy to find.
- **Postgres enums for status, reason and resolution.** Values are validated by the database, and sorting by status follows the lifecycle order because enums sort in declaration order.
- **`NUMERIC(10,2)` for money**, never floats.
- **Reference numbers from a sequence** (`RET-1001`, `RET-1002`...). The client never supplies one. Gaps are possible if an insert fails, which is acceptable for a human-readable reference.
- **Soft delete with a `deleted_at` column.** The row stays in the database, and the unique index ignores removed rows so the same item can be raised again later.
- **Case-insensitive duplicate detection.** `ORD-101` and `ord-101` count as the same order.
- **Consistent response envelope** (`data`/`meta` and `error`) and machine-readable error codes, so the UI can show the server's own message.
- **Status codes.** 400 means the request was malformed or invalid, 404 means not found, 409 means the request conflicts with the record's current state (duplicate, locked, cannot remove), and 422 is used for the lifecycle endpoint (illegal transition and invalid transition payload).

### Interface

- Status badges with colour and a dot in the list.
- Debounced search, so a request is not fired on every keystroke.
- Loading, empty and error states.
- Only the legal actions for a request's current state are offered, using the same functions as the server.
- Server error messages are shown to the user.
- The list switches to a card layout on small screens.

---

## Assumptions

- Single desk, no authentication. A note's author name is supplied by the client (default "Support Agent").
- There is no orders table. `order_id` and `item_sku` are free-text identifiers because the brief does not provide an order system.
- The brief says customer and item details are locked from Approved onward, so they remain editable in Open and In Review. `reason` is treated as a detail and is editable in those states too.
- Quantity is not checked against the original order, since there is no order data to check against.
- Resolution and refund amount are set at the moment of approval and are not editable afterwards.
- Removing a request that is already removed returns 404.

---

## Known limitations and what I would do next

Being upfront about what is missing:

- **No concurrency guard on state changes.** The transition, edit and remove routes read the current status and then write in a separate query, with no transaction or `WHERE status = <expected>` condition. Two agents acting on the same request at the same instant could both pass the check. The duplicate-request rule is safe under races (the unique index decides), but the lifecycle rules are not yet. Next step: make each change a single atomic `UPDATE ... WHERE id = $1 AND status = $2` (or use `SELECT ... FOR UPDATE` in a transaction) and return 409 when no row matches.
- **Notes are immutable by convention, not by the database.** No endpoint edits or deletes notes, but a trigger or revoked privileges would enforce it.
- **No status-history or audit table.** Status changes are not recorded anywhere except the current row.
- **`updated_at` is set by the application**, not by a database trigger.
- **Search uses `ILIKE '%term%'`** with no trigram index, and `%` and `_` in the search text are not escaped. Fine at this scale, and a `pg_trgm` index would fix it at larger scale.
- **Offset pagination.** Simple and adequate here, and keyset pagination would be better for very deep pages.
- **No automated tests.** The rules were checked manually. I would add API tests for every rule, especially the illegal transitions, the duplicate and locked cases, and the concurrent-request case.
- **No authentication or per-agent identity.**

---

## AI assistance

I used an AI assistant (Google Gemini) while building this for planning, scaffolding and drafting code. I reviewed the schema, rules and routes and can explain them.

---
