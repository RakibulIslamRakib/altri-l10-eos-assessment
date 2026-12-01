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

All tests run unattended via one command and validate business rules, RBAC security, DB constraints, and concurrency guarantees:

```bash
# Linux / macOS
./run_tests.sh

# Windows PowerShell
.\run_tests.ps1
```

Or run individual suites directly:
```bash
# Backend unit, rule, auth, DB-constraint, and concurrency tests
cd backend && pytest

# Playwright 2-browser real-time E2E test (against running stack)
cd frontend && npm run test:e2e
```

### Fixture, Clock Strategy & Failure Artifact
- **Clock Strategy**: All domain logic reads time from `TimeProvider` bound to `APP_NOW` (`2026-11-11T15:00:00Z`) in `America/Chicago`. The meeting timer anchors its client tick to the server-computed `elapsed_seconds` snapshot rather than `Date.now()` vs `section_started_at`, keeping the timer accurate under any `APP_NOW`.
- **Fixture Strategy**: Backend tests use an isolated temporary SQLite WAL database seeded idempotently from `seed.json`, enabling true multi-threaded concurrency testing on the `idx_unsolved_measurable_issue` partial unique index. Playwright uses two isolated `BrowserContext` instances (`u2` Facilitator, `u4` Attendee).
- **Failure Artifact**: A captured Playwright trace from debugging a timing race in the E2E suite is included at [`docs/artifacts/sample-failure-trace.zip`](./docs/artifacts/sample-failure-trace.zip) (inspect via `npx playwright show-trace docs/artifacts/sample-failure-trace.zip`).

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
