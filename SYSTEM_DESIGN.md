# Technical System Design & Architectural Blueprint
**Role**: Principal / Senior AI-First Software Architect  
**Project**: Ninety.io Core Loop & Level 10 Meeting Platform  
**Target Organization**: Altri (`altri.ai`)

---

## 1. High-Level Architecture & Component Topology

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Presentation Layer (Next.js 14/15 + shadcn/ui)"]
        UI_UserSwitcher["User Context Switcher (Admin/Member/Observer)"]
        UI_TeamPage["Team Page (Scorecard, Issues, To-Dos, Rocks)"]
        UI_MeetingPage["Level 10 Meeting Page (Real-Time Synchronized)"]
        UI_Store["Client State & React Query / WS Hook"]
    end

    subgraph APILayer ["Application & API Gateway Layer (FastAPI)"]
        MW_Auth["RBAC & Team Isolation Guard"]
        MW_Clock["Fixed Clock Provider (APP_NOW & America/Chicago)"]
        EP_REST["Documented REST API Endpoints"]
        WS_Engine["WebSocket Meeting Real-Time Manager"]
    end

    subgraph DomainLayer ["Domain Services & Business Engine"]
        SVC_Rules["Pure Business Rules Engine (Section 2.6)"]
        SVC_Meeting["Meeting State Machine & Timer Service"]
        SVC_Issue["Issue Idempotency & Lifecycle Service"]
    end

    subgraph StorageLayer ["Data Persistence Layer (PostgreSQL 16)"]
        DB_Postgres[("PostgreSQL Database")]
        IDX_UniquePartial["Unique Partial Index: (measurable_id, week_start) WHERE solved_at IS NULL"]
    end

    UI_UserSwitcher --> UI_Store
    UI_TeamPage --> UI_Store
    UI_MeetingPage --> UI_Store
    UI_Store -- "REST / HTTP (JSON)" --> EP_REST
    UI_Store -- "Bidirectional WebSocket" --> WS_Engine

    EP_REST --> MW_Auth
    EP_REST --> MW_Clock
    WS_Engine --> SVC_Meeting

    MW_Auth --> DomainLayer
    DomainLayer --> DB_Postgres
    SVC_Issue --> IDX_UniquePartial
```

---

## 2. Database Schema & Data Integrity Design

The database schema is strictly normalized and enforced with foreign keys, check constraints, and a unique partial index to guarantee data integrity at the database engine level.

### 2.1 Entity Relationship Diagram

```mermaid
erDiagram
    COMPANIES ||--o{ TEAMS : owns
    TEAMS ||--o{ TEAM_MEMBERSHIPS : includes
    USERS ||--o{ TEAM_MEMBERSHIPS : has
    TEAMS ||--o{ MEASURABLES : tracks
    MEASURABLES ||--o{ SCORES : records
    TEAMS ||--o{ ROCKS : targets
    ROCKS ||--o{ MILESTONES : contains
    TEAMS ||--o{ ISSUES : logs
    ISSUES ||--o{ TODOS : spawns
    TEAMS ||--o{ MEETINGS : conducts
    MEETINGS ||--o{ MEETING_ATTENDEES : records
    MEETINGS ||--o{ MEETING_RATINGS : captures

    USERS {
        string id PK
        string name
        string email
        string role "admin | team_member | observer"
    }

    TEAMS {
        string id PK
        string company_id FK
        string name
    }

    MEASURABLES {
        string id PK
        string team_id FK
        string name
        string owner_id FK
        string unit "count | percent | currency"
        jsonb goal "{type: at_least|at_most|between|exactly, value, min, max}"
    }

    SCORES {
        int id PK
        string measurable_id FK
        date week_start "Monday in America/Chicago"
        numeric value
        timestamp updated_at
    }

    ISSUES {
        string id PK
        string team_id FK
        string title
        string owner_id FK
        int priority "1..5 or null"
        string measurable_id FK "nullable"
        date week_start "nullable"
        timestamp created_at
        timestamp solved_at "nullable"
        text resolution_note "nullable"
    }

    TODOS {
        string id PK
        string team_id FK
        string title
        string owner_id FK
        date due_date "Company calendar date"
        timestamp done_at "nullable"
        string source_issue_id FK "nullable"
        timestamp created_at
    }

    ROCKS {
        string id PK
        string team_id FK
        string title
        string owner_id FK
        string quarter "e.g. 2026-Q4"
        string status "on_track | off_track | complete"
    }

    MILESTONES {
        string id PK
        string rock_id FK
        string title
        date due_date
        boolean done
    }

    MEETINGS {
        string id PK
        string team_id FK
        string facilitator_id FK
        string current_section "scorecard | ids | conclude | ended"
        timestamp started_at
        timestamp section_started_at
        timestamp ended_at "nullable"
    }
```

### 2.2 Concurrency & Idempotency Guarantee: Unique Partial Index
To guarantee **zero duplicate Issues** when multiple team members click *"Make it an Issue"* at the exact same millisecond:
```sql
CREATE UNIQUE INDEX idx_unsolved_measurable_issue 
ON issues (measurable_id, week_start) 
WHERE solved_at IS NULL AND measurable_id IS NOT NULL;
```
**Transaction Flow**:
```sql
BEGIN;
-- Attempt atomic insertion with conflict handling
INSERT INTO issues (id, team_id, title, owner_id, measurable_id, week_start, created_at)
VALUES (:id, :team_id, :title, :owner_id, :measurable_id, :week_start, :now)
ON CONFLICT (measurable_id, week_start) WHERE solved_at IS NULL
DO NOTHING;

-- Return current unsolved issue (either newly created or pre-existing)
SELECT * FROM issues 
WHERE measurable_id = :measurable_id 
  AND week_start = :week_start 
  AND solved_at IS NULL 
LIMIT 1;
COMMIT;
```

---

## 3. Fixed Clock & Timezone Architecture

System clock (`datetime.now()`) is strictly prohibited across domain services. A centralized `TimeProvider` injects deterministic time:

```python
import os
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo

CHICAGO_TZ = ZoneInfo("America/Chicago")

class TimeProvider:
    @staticmethod
    def now_utc() -> datetime:
        env_val = os.getenv("APP_NOW", "2026-11-11T15:00:00Z")
        return datetime.fromisoformat(env_val.replace("Z", "+00:00"))

    @staticmethod
    def now_company() -> datetime:
        return TimeProvider.now_utc().astimezone(CHICAGO_TZ)

    @staticmethod
    def today_company() -> date:
        return TimeProvider.now_company().date()

    @staticmethod
    def get_week_start(d: date) -> date:
        # Monday is 0 in python weekday()
        return d - timedelta(days=d.weekday())

    @staticmethod
    def get_current_week_start() -> date:
        return TimeProvider.get_week_start(TimeProvider.today_company())

    @staticmethod
    def get_rolling_13_weeks() -> list[date]:
        curr = TimeProvider.get_current_week_start()
        return [curr - timedelta(weeks=i) for i in reversed(range(13))]
```

---

## 4. Business Rules Engine Specification

### 4.1 Exact Math & Half-Up Rounding
Python's standard `round()` uses round-to-even (banker's rounding). The spec explicitly mandates **round half up**:
```python
from decimal import Decimal, ROUND_HALF_UP

def round_half_up(value: float | Decimal, decimals: int = 0) -> Decimal:
    d = Decimal(str(value))
    target_format = Decimal("1") if decimals == 0 else Decimal("0." + "0" * decimals)
    return d.quantize(target_format, rounding=ROUND_HALF_UP)
```

### 4.2 Measurable Status Logic
- Closed week without score $\implies$ `off_track`.
- Current week without score $\implies$ `pending`.
- Comparison with Goal:
  - `at_least`: `score >= goal_value`
  - `at_most`: `score <= goal_value`
  - `between`: `min_value <= score <= max_value`
  - `exactly`: `score == goal_value`

### 4.3 To-Do Completion Rate
- Due week: Defined by Monday `week_start` through Sunday in Chicago time.
- Cutoff timestamp: Sunday 23:59:59.999999 Chicago time.
- If `done_at` is present and converted to Chicago time $\le$ cutoff, it is counted as `done`.
- If completed after the due week ends, it counts as `not done` for that week.
- Exact ratio: $\dfrac{\text{done}}{\text{due}}$.
- Target test: $\text{exact ratio} \ge 0.90$ (`meets_target = True`).

### 4.4 Rock Status & Progress
- If Rock status is `complete` $\rightarrow$ `complete`.
- If Rock status is `off_track` $\rightarrow$ `off_track`.
- If any milestone has `not done` AND `due_date < today_company` $\rightarrow$ `off_track`.
- Otherwise $\rightarrow$ `on_track`.
- Progress: $\text{round\_half\_up}\left(\dfrac{\text{completed milestones}}{\text{total milestones}} \times 100\right)$.

---

## 5. Real-Time Level 10 Meeting Architecture

### 5.1 Meeting State Machine
```mermaid
stateDiagram-v2
    [*] --> SCORECARD : Facilitator starts meeting (5 min / 300s)
    SCORECARD --> IDS : Facilitator advances (60 min / 3600s)
    IDS --> CONCLUDE : Facilitator advances (10 min / 600s)
    CONCLUDE --> ENDED : Facilitator ends meeting
    ENDED --> [*]
```

### 5.2 Server-Owned Timer Protocol
1. **Server Ownership**: The server records `section_started_at`. Elapsed time is derived dynamically:
   $$\text{elapsed} = \text{APP\_NOW} - \text{section\_started\_at}$$
2. **Overrun Handling**: When elapsed exceeds allotted section time, timer turns negative/overrun. It **never auto-advances**.
3. **Synchronization Transport**:
   - WebSocket endpoint: `/ws/meetings/{team_id}`
   - Broadcast events: `meeting_started`, `section_advanced`, `attendee_joined`, `rating_updated`, `meeting_ended`.
4. **Late Join & Recovery**:
   - Clients hitting `GET /api/meetings/{team_id}/current` receive current state snapshot: section, elapsed seconds, active attendees, and ratings.
   - Upon WebSocket connection, the client seamlessly reconciles with live events.

---

## 6. Security & Server-Enforced RBAC

Every API route is guarded by dependency injection:
```python
async def require_team_access(
    team_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
) -> Team:
    if user.role == "admin":
        return get_team_or_404(db, team_id)
    membership = get_membership(db, user.id, team_id)
    if not membership:
        raise HTTPException(status_code=403, detail="Forbidden: You are not a member of this team")
    return get_team_or_404(db, team_id)

async def require_write_access(
    team_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    team = await require_team_access(team_id, user, db)
    if user.role == "observer":
        raise HTTPException(status_code=403, detail="Forbidden: Observers have read-only access")
    return team
```

---

## 7. Automated Testing Architecture & Quality Gates

The test suite is structured into 4 deterministic layers runnable via a single command:

1. **Rule Engine Unit Tests (`pytest tests/test_rules.py`)**:
   - Exact boundary cases for all goals (`at_least`, `at_most`, `between`, `exactly`).
   - Closed week vs current week missing score rules.
   - To-Do completion rate with Sunday 23:59:59 boundary conditions.
   - Overdue calculation on `today` boundary.
   - Rock progress rounding and milestone status inheritance.
   - Issue sorting algorithm validation.
2. **RBAC & Security Tests (`pytest tests/test_auth.py`)**:
   - Team Member attempting to read foreign team $\implies$ 403 Forbidden / 404.
   - Observer attempting write action (score edit, create issue, solve issue) $\implies$ 403 Forbidden.
   - Unauthenticated requests $\implies$ 401 Unauthorized.
3. **Concurrency Stress Tests (`pytest tests/test_concurrency.py`)**:
   - 25 concurrent asynchronous HTTP workers triggering `Make it an Issue` for the same measurable and week.
   - Assert: Exactly 1 issue created in database; all 25 workers receive HTTP 200 with identical issue ID.
4. **Playwright Real-Time E2E (`npx playwright test tests/e2e/meeting_sync.spec.ts`)**:
   - 2 isolated browser contexts (Browser A: Facilitator, Browser B: Attendee).
   - Facilitator advances from Scorecard $\rightarrow$ IDS $\rightarrow$ Conclude.
   - Assert: Browser B reflects section changes and timer sync within $< 500\text{ms}$.
   - Failure artifacts generated automatically: video recording, screenshots, and trace zip.

---

## 8. Docker Compose & Deployment Topology

```yaml
version: '3.8'

services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgrespassword
      POSTGRES_DB: altri_db
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 3s
      timeout: 3s
      retries: 5

  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
    environment:
      DATABASE_URL: postgresql://postgres:postgrespassword@db:5432/altri_db
      APP_NOW: "2026-11-11T15:00:00Z"
      COMPANY_TIMEZONE: "America/Chicago"
    ports:
      - "8000:8000"
    depends_on:
      db:
        condition: service_healthy

  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
    environment:
      NEXT_PUBLIC_API_URL: "http://localhost:8000"
      NEXT_PUBLIC_WS_URL: "ws://localhost:8000"
    ports:
      - "3000:3000"
    depends_on:
      - backend

volumes:
  pgdata:
```
