# Architectural Decision Record (ADR)
**Candidate**: Md Rakibul Islam (Senior AI-First Software Engineer)  
**Company / Project**: Altri (`altri.ai`) - Ninety.io EOS Edition Core Loop

---

## 1. Data Model & Source Linkage Architecture
### Decisions
* **Normalized Relational Schema with Foreign Keys**: Modeled in PostgreSQL with explicit relational integrity between `companies`, `teams`, `users`, `measurables`, `scores`, `rocks`, `milestones`, `issues`, `todos`, and `meetings`.
* **Issue Source Linkage**: Issues carry optional nullable foreign references `measurable_id` (FK to `measurables.id`) and `week_start` (calendar date of Monday). This cleanly preserves origin metadata while supporting independent issues created directly by users.
* **To-Do Source Linkage**: To-Dos carry a direct `source_issue_id` (FK to `issues.id`), explicitly capturing origin while enabling 7-day action item lifecycle tracking.

### Tradeoffs
* *Alternative considered*: Storing unstructured `source` JSON blobs on `issues` and `todos`.
* *Evaluation*: While JSON blobs allow arbitrary metadata, they prevent DB-level referential integrity, foreign key cascading, and database-level unique constraints. Strongly-typed relational columns guarantee strict referential validity and allow partial unique indexes.

---

## 2. API Design & Security Boundaries
### Decisions
* **RESTful Resource Hierarchy**: Designed with predictable URL hierarchies (`/api/teams/{team_id}/scorecard`, `/api/teams/{team_id}/issues`, `/api/teams/{team_id}/meetings`).
* **Strict Server-Enforced RBAC**: Authorization is verified exclusively at the API layer via dependency injection (`require_team_access`, `require_write_access`).
  * `Admin`: Full access across all teams.
  * `Team Member`: Read and mutate records in assigned teams only.
  * `Observer`: Strictly read-only access. Write endpoints return HTTP 403 Forbidden.
  * Foreign team access attempts return HTTP 403 / 404 regardless of guessed IDs.
* **Predictable Error Contracts**: Standard RFC 7807 JSON error responses (`detail` string message).

### Tradeoffs
* *Alternative considered*: GraphQL.
* *Evaluation*: REST with FastAPI and Pydantic v2 delivers sub-millisecond serialization, zero-overhead client calls, native Swagger/OpenAPI documentation, and explicit per-route middleware authorization.

---

## 3. Real-Time Transport, State Ownership & Recovery
### Decisions
* **Transport**: Bidirectional WebSockets (`/ws/meetings/{team_id}`) backed by an in-memory broadcast manager (`ConnectionManager`) with connection pooling and heartbeat management.
* **Server-Owned Meeting State**: The server authoritative engine controls the meeting state machine. The server persists `started_at` and `section_started_at` in UTC. Elapsed time is computed dynamically on the server:
  $$\text{elapsed} = \text{APP\_NOW} - \text{section\_started\_at}$$
  When elapsed time exceeds the allotted section duration (Scorecard: 300s, IDS: 3600s, Conclude: 600s), the timer turns negative/overrun and **never auto-advances**. Only the facilitator can advance or end sections.
* **State Recovery & Reconnection**: Upon WebSocket reconnect or page refresh, clients query `GET /api/teams/{team_id}/meetings/current` to immediately hydrate the exact live state snapshot, then subscribe to subsequent broadcast events.

### Tradeoffs
* *Alternative considered*: Client-driven countdown timer.
* *Evaluation*: Client timers drift and fail across multiple tabs. Server state ownership guarantees every attendee observes the exact same second, and refreshes never lose timer progress.

---

## 4. Concurrent "Make it an Issue" Idempotency & Deduplication
### Decisions
* **Engine-Level Unique Partial Index**:
  ```sql
  CREATE UNIQUE INDEX idx_unsolved_measurable_issue 
  ON issues (measurable_id, week_start) 
  WHERE solved_at IS NULL AND measurable_id IS NOT NULL;
  ```
* **Conflict Resolution**:
  The application wraps issue creation in a database transaction. If two users or concurrent worker threads hit *"Make it an Issue"* at the exact same millisecond:
  1. The first insert succeeds and commits.
  2. The second insert raises a PostgreSQL `UniqueViolation` / `IntegrityError`.
  3. The exception handler catches the conflict, rolls back the sub-transaction, and performs a read to return the existing unsolved issue.
  4. Both concurrent requests receive HTTP 200 with the exact same Issue ID.

### Tradeoffs
* *Alternative considered*: Application-level mutex or pre-check (`SELECT ... before INSERT`).
* *Evaluation*: Application-level checks suffer from classic Time-Of-Check to Time-Of-Use (TOCTOU) race conditions in multi-threaded or multi-instance deployments. Database unique constraints provide mathematical guarantee against duplicate writes.

---

## 5. Immutable Past Meeting Summaries Architecture
### Proposed Architectural Strategy (Future Evolution)
To guarantee past meeting summaries remain permanently frozen even if scores, issues, or to-dos are edited later:
1. **Event Snapshotting at Conclude**:
   When the facilitator calls `POST /api/teams/{team_id}/meetings/{meeting_id}/end`, the server compiles a frozen JSON document containing:
   * The snapshot of reviewed week scores and statuses at that instant.
   * Array of issue IDs and descriptions solved during the meeting window.
   * Array of to-do IDs and descriptions created during the meeting window.
   * Attendees and final average rating.
2. **Dedicated `meeting_summaries` Table**:
   Persist this frozen payload into a write-once table:
   ```sql
   CREATE TABLE meeting_summaries (
       meeting_id VARCHAR(50) PRIMARY KEY REFERENCES meetings(id),
       summary_data JSONB NOT NULL,
       finalized_at TIMESTAMP NOT NULL
   );
   ```
   Subsequent summary queries fetch exclusively from `meeting_summaries`, ensuring historical audit accuracy regardless of upstream entity modifications.

---

## 6. Bonus: Scaling to 1,000 Companies
To evolve this single-company deployment to 1,000+ concurrent companies:
1. **Tenant Isolation**: Add `company_id` to all top-level queries and enforce PostgreSQL Row-Level Security (RLS) policies or mandatory `company_id` scoping in FastAPI dependencies.
2. **Composite Indexing**: Prefix hot indexes (`(company_id, team_id, ...)`), especially on `scores(measurable_id, week_start)` and `issues(team_id, solved_at)`.
3. **Horizontal WebSocket Fan-Out**: Replace the in-memory `ConnectionManager` dict with **Redis Pub/Sub** (`meeting:{team_id}` channels) so multiple FastAPI worker replicas broadcast meeting state transitions seamlessly across all connected pods.
4. **Connection Pooling**: Place **PgBouncer** in transaction-pooling mode in front of PostgreSQL to handle thousands of short-lived API requests.
