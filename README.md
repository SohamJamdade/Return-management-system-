# ReturnDesk

A server-enforced returns and replacement management desk built with **Next.js (App Router)**, **React**, **TypeScript**, **PostgreSQL**, and **Tailwind CSS**.

- **Live Application:** `<UPDATE_WITH_VERCEL_URL>`
- **Repository:** https://github.com/SohamJamdade/Return-management-system-
- **Time Spent:** ~4 hours

---

## Setup From a Clean Machine

### Prerequisites
- **Node.js** 20+
- **PostgreSQL** 15+ (local instance or hosted Postgres such as Neon or Supabase)

### Steps
1. **Clone the repository and install dependencies**
   ```bash
   git clone [https://github.com/SohamJamdade/Return-management-system-.git](https://github.com/SohamJamdade/Return-management-system-.git)
   cd Return-management-system-
   npm install
Configure environment variables
Bash
cp .env.example .env
Open .env and set DATABASE_URL to your PostgreSQL connection string:
Code snippet
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/returndesk"
(Make sure the target database returndesk exists in PostgreSQL before running the init script, e.g., createdb returndesk.)
Initialize the database schema and load seed data
Bash
npm run db:init
npm run db:seed
npm run db:init executes db/schema.sql to create custom enums, sequences, tables, constraints, and indexes.
npm run db:seed populates 35 return requests spread across all 5 statuses (OPEN, IN_REVIEW, APPROVED, REJECTED, COMPLETED) and all 5 return reasons (DAMAGED, WRONG_ITEM, SIZE_ISSUE, NOT_AS_DESCRIBED, CHANGED_MIND), with chronological internal notes attached to several requests.
Start the application
Bash
npm run dev
Open http://localhost:3000.
Architecture & Design Decisions
1. Database Schema & Defense in Depth (db/schema.sql)
Business rules are enforced at the PostgreSQL layer so invalid states cannot be persisted even under concurrent requests or direct database writes:
PostgreSQL Enums (return_status, return_reason, resolution_type): Restricts status, reason, and resolution values at the type level.
Atomic Reference Sequence (return_ref_seq): reference_code defaults to 'RET-' || nextval('return_ref_seq')::text, generating unique human-readable identifiers (RET-1001, RET-1002, ...) inside PostgreSQL without race-prone SELECT MAX queries.
Database CHECK Constraints (Business Rule 2):
chk_approval_resolution: Requires resolution IS NOT NULL when status is APPROVED or COMPLETED, and requires resolution IS NULL for earlier/rejected states.
chk_refund_amount: Requires refund_amount > 0 when resolution = 'REFUND', and requires refund_amount IS NULL for REPLACEMENT or STORE_CREDIT.
Composite Partial Unique Index (Business Rule 3): idx_one_live_request_per_order_item enforces uniqueness on (LOWER(order_id), LOWER(item_sku)) WHERE status NOT IN ('REJECTED', 'COMPLETED') AND deleted_at IS NULL. Duplicate live requests are blocked atomically, while closed (COMPLETED) or REJECTED requests allow a new return request for the same order and item.
Soft Deletion (deleted_at) & Append-Only Notes (request_notes): Taking a request off the desk sets deleted_at = NOW() without destroying the row, and ON DELETE RESTRICT on request_notes protects historical records. Notes have no updated_at column and no update/delete endpoints.
2. Shared Domain & Validation Layer (src/lib/)
src/lib/domain.ts: Pure functions (canTransition, getAllowedTransitions, canEditDetails, canRemoveRequest) define the lifecycle state machine once and are imported by both API handlers and React UI components so business logic is never duplicated.
src/lib/validation.ts: Zod schemas validate incoming request payloads, query parameters, and cross-field approval rules at the API boundary before hitting PostgreSQL.
Parameterized SQL (pg): GET /api/requests builds dynamic WHERE clauses using $1, $2... parameter bindings and maps sortBy / sortOrder against an explicit column allow-list so search, filtering, sorting, and pagination execute natively in PostgreSQL without SQL injection risk.
3. REST API & HTTP Semantics (src/app/api/requests/)
All endpoints return a consistent JSON envelope ({ data, meta? } on success; { error: { code, message, details? } }) with honest HTTP status codes:
GET /api/requests — Combined server-side search (q across reference code, customer name/email, and order ID), filtering (status, reason), sorting (sortBy, sortOrder), and pagination (page, limit).
POST /api/requests — Raises a new OPEN request (201), returns 400 VALIDATION_ERROR on invalid fields, or 409 DUPLICATE_LIVE_REQUEST if an active request already exists for that order and SKU.
GET /api/requests/[id] — Returns full request details and chronological notes (200), or 404 NOT_FOUND if missing or soft-deleted.
PATCH /api/requests/[id] — Edits customer, item, or reason details (200), or refuses with 409 REQUEST_LOCKED once status is APPROVED, REJECTED, or COMPLETED (Business Rule 4).
POST /api/requests/[id]/transition — Dedicated state-machine endpoint enforcing legal transitions (OPEN -> IN_REVIEW -> APPROVED | REJECTED, APPROVED -> COMPLETED) and approval resolution rules (200), returning 422 ILLEGAL_STATUS_TRANSITION or 422 INVALID_TRANSITION_PAYLOAD on violations (Business Rules 1 & 2).
DELETE /api/requests/[id] — Soft-deletes requests in OPEN or REJECTED status (200), refusing IN_REVIEW, APPROVED, or COMPLETED requests with 409 REMOVAL_FORBIDDEN (Business Rule 5).
POST /api/requests/[id]/notes — Appends an immutable internal note at any point in a request's lifecycle (201).
Assumptions & Trade-offs
Single-tenant support desk: Authentication and role-based access control were intentionally omitted in favor of an optional author_name input on notes so evaluators can test all workflows immediately without login setup.
Order & item fields stored directly on return_requests: Rather than introducing a separate orders table (which would require mocking an external Order Management System), order_id and item_sku are modeled directly on each return request and constrained via a case-insensitive composite partial unique index.
Dedicated /transition endpoint vs. overloading PATCH: Separating metadata edits (PATCH /api/requests/[id]) from lifecycle state transitions (POST /api/requests/[id]/transition) cleanly isolates Business Rule 4 (locking details after decision) from Business Rules 1 & 2 (state graph and resolution validation).
