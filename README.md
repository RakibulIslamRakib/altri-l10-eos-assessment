# Altri Level 10 Meeting & Execution Platform (Ninety.io EOS Edition)

An enterprise-grade execution platform modeled after **Ninety.io (EOS Edition)**. Built with **Next.js (TypeScript, Tailwind, shadcn/ui)**, **FastAPI (Python)**, and **PostgreSQL**.

---

## 🚀 Quickstart with Docker Compose

To start the complete stack with PostgreSQL, FastAPI backend, and Next.js frontend loaded with seed data:

```bash
docker compose up --build
```

- **Frontend Application**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Backend & Swagger Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Database**: PostgreSQL on `localhost:5432` (`altri_db`)

The database is seeded automatically on startup. The seed script is idempotent and safe to rerun.

---

## 📊 Rules Report Command

The rules report command prints every computed value in Section 2.6 as JSON, calculated dynamically from the database for `APP_NOW`:

```bash
# Inside the backend directory
cd backend
python -m app.scripts.rules_report
```

The output matches the required format in the brief and is committed in the repository root as [`rules_report.json`](./rules_report.json).

---

## 🧪 Automated Testing Suite

All tests run unattended via one command and validate business rules, RBAC security, and concurrency guarantees:

```bash
# Run all backend unit, rule, auth, and concurrency tests
cd backend
pytest
```

### Test Coverage Highlights
1. **Rule Tests (`test_rules.py`)**: 11 unit tests covering every rule in Section 2.6 with exact boundary conditions (`at_least`, `at_most`, `between`, `exactly`, missing scores, half-up rounding, 90% To-Do completion benchmark, overdue detection, Rock progress, and Issue sorting).
2. **Security & RBAC Tests (`test_auth.py`)**: Validates that Team Members cannot read foreign team data (HTTP 403 Forbidden), Observers are strictly restricted to read-only actions (HTTP 403 Forbidden), and Admins have global multi-team privileges.
3. **Concurrency Stress Tests (`test_concurrency.py`)**: Spawns 15 parallel worker threads executing concurrent *"Make it an Issue"* requests for the same off-track measurable and week. Asserts exactly 1 issue is created in PostgreSQL and all workers receive HTTP 200 with the identical issue ID.
4. **End-to-End Multi-Browser Test (`frontend/tests/e2e/meeting_sync.spec.ts`)**: Runs two isolated browser contexts in Playwright where the facilitator advances the meeting agenda (Scorecard $\rightarrow$ IDS $\rightarrow$ Conclude) and the second attendee browser reflects the section change, timer sync, and live ratings in real time.

```bash
# Run Playwright E2E tests
cd frontend
npm run test:e2e
```

---

## 🏛️ System Architecture & Decisions

Detailed architectural choices and trade-offs are documented in [`DECISION_RECORD.md`](./DECISION_RECORD.md):
- **Data Model**: Normalized relational PostgreSQL schema with referential integrity and source linkages (`measurable_id`, `week_start`, `source_issue_id`).
- **Concurrency & Idempotency**: PostgreSQL Unique Partial Index (`idx_unsolved_measurable_issue`) on `(measurable_id, week_start) WHERE solved_at IS NULL` guarantees zero duplicate issues under race conditions.
- **Fixed Clock**: Centralized `TimeProvider` bound to `APP_NOW` (`2026-11-11T15:00:00Z`) and `America/Chicago` timezone.
- **Real-Time Engine**: WebSocket channel (`/ws/meetings/{team_id}`) with server-owned section timer and dynamic elapsed time calculation.
- **Past Meeting Preservation**: Snapshotting finalized summaries into an immutable store upon conclusion.

---

## 🤖 AI Tools Used & Development Methodology

As an **AI-First Software Engineer**, modern AI tools were integrated across the software development lifecycle:
* **Architecture Ideation & Schema Design**: Used Google Antigravity / Claude Code to evaluate data model tradeoffs between JSON source blobs versus normalized relational tables with partial indexes.
* **Rapid Prototyping & Boilerplate Generation**: Accelerated the implementation of Pydantic v2 schemas, SQLAlchemy entities, and Tailwind component scaffolding.
* **Boundary Test Generation**: Generated exhaustive edge-case test suites for math rounding (`ROUND_HALF_UP`) and timezone cutoff timestamps.
* **Strict Ownership Philosophy**: All architectural decisions, concurrency guarantees, and business logic were manually verified, tested, and defended without outsourcing engineering ownership.

---

## ⚠️ Assumptions & Known Limitations
1. **User Authentication**: As specified in Section 2.1 (out-of-scope sign-up), authentication is simulated via the `X-User-Id` header and an interactive User Switcher in the top navigation bar.
2. **Timezone**: Assumes the company timezone is `America/Chicago` (CST/CDT) across all teams.
3. **Timer Overrun**: When an agenda section exceeds its allotted duration, the server-owned timer displays negative overrun time and does not auto-advance, ensuring the facilitator maintains human-in-the-loop control.
