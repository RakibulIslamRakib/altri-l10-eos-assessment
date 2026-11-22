# Altri Senior AI-First Software Engineer Assessment: Context & Specification Reference

## 1. Executive Summary & Objective
This project is an enterprise-grade execution platform modeled after **Ninety.io** (specifically its **EOS - Entrepreneurial Operating System** edition). The core loop drives high-performing leadership teams through weekly iterations:
$$\text{Measure} \longrightarrow \text{Commit} \longrightarrow \text{Resolve}$$

1. **Measure**: Weekly **Measurables** tracking business health on a rolling 13-week **Scorecard**.
2. **Commit**: Quarterly **Rocks** (with milestones) and weekly **To-Dos** assigning clear ownership and deadlines.
3. **Resolve**: Off-track metrics and operational roadblocks are captured as **Issues**, prioritized, solved during the weekly **Level 10 Meeting (L10)** via **IDS (Identify, Discuss, Solve)**, generating actionable follow-up To-Dos.

---

## 2. Scope & Boundaries

### In Scope
- **Scorecard (Measurables & Scores)**: Rolling 13 weeks (ending at current week). Inline score editing (last-save-wins). Off-track status triggers idempotent `Make it an Issue`.
- **Issues (IDS)**: Prioritized backlog (Priority 5 down to 1, oldest first within priority, unprioritized last). State transitions (`unsolved` $\rightarrow$ `solved` with required resolution note). Creation of linked 7-day To-Dos directly from an Issue.
- **To-Dos**: Title, owner, due date, completion timestamp, source issue link. Completion rate calculation for last closed week against 90% benchmark. Overdue detection based on `APP_NOW`.
- **Rocks & Milestones**: Read-only display of current quarter rocks with calculated status and whole percentage progress from milestones.
- **Level 10 Meeting (Real-Time)**: Synchronized 3-phase agenda (`Scorecard`: 5 min $\rightarrow$ `IDS`: 60 min $\rightarrow$ `Conclude`: 10 min). Facilitator control, server-owned timer, real-time broadcast to all attendees. Attendee ratings (1–10) in Conclude. Immutable meeting summary on conclusion.
- **Rules Report**: Standalone CLI command outputting `rules_report.json` evaluating every rule in Section 2.6 across all teams and weeks.
- **Security & Authorization**: Server-enforced Role-Based Access Control (RBAC) across 3 roles: `Admin`, `Team Member`, `Observer`.
- **Testing & Tooling**: Comprehensive automated tests (Rules, RBAC, Concurrency/Idempotency, and Playwright 2-browser real-time E2E). Full Docker Compose orchestration.

### Strictly Out of Scope
- User self-registration / sign-up (use seeded user switcher).
- Email notifications, external integrations, billing/invoicing.
- Private To-Dos and Long-Term Issues.
- Creating/editing Teams, Users, Measurables, or Rocks (fixed from `seed.json`).
- Meeting history list page (historical ended meetings are accessible via API summary).

---

## 3. Seed Data Specification & Environment Parameters

### Environment Variables
- `APP_NOW`: ISO 8601 UTC timestamp. Defaults to `2026-11-11T15:00:00Z` (Wednesday, Nov 11, 2026, 09:00 AM America/Chicago). The application and all business logic must read current time exclusively from this variable/provider, never system wall-clock.
- `COMPANY_TIMEZONE`: `America/Chicago`.
- `DATABASE_URL`: PostgreSQL connection string.

### Seed Dataset Structure (`seed.json`)
- **Company**: 1 company (`Acme Corp`, timezone `America/Chicago`).
- **Teams**: 3 teams (`team_lead`, `team_sales`, `team_eng`).
- **Users**: 9 users across `admin`, `team_member`, and `observer`.
- **Memberships**: Explicit user-to-team mapping.
- **Measurables**: 7 measurables across teams, with goals (`at_least`, `at_most`, `between`, `exactly`) and 83 historical weekly scores.
- **Rocks & Milestones**: 7 Q4 2026 Rocks and 12 Milestones.
- **Issues**: 9 issues (unsolved and solved with notes).
- **To-Dos**: 20 to-dos with due dates, completion timestamps, and issue linkages.
- **Meetings**: 2 historical ended meetings (`mt1`, `mt2`) with attendees and ratings.

---

## 4. Role-Based Access Control (RBAC) Matrix

| Capability / Action | Admin | Team Member | Observer |
| :--- | :---: | :---: | :---: |
| Access Team Data | All Teams | Assigned Teams Only | Assigned Teams Only |
| Edit Measurable Score | ✅ | ✅ (Own Teams) | ❌ (Read-only) |
| Make it an Issue from Scorecard | ✅ | ✅ (Own Teams) | ❌ (Read-only) |
| Create / Prioritize / Solve Issue | ✅ | ✅ (Own Teams) | ❌ (Read-only) |
| Create To-Do / Toggle Done | ✅ | ✅ (Own Teams) | ❌ (Read-only) |
| Assignee / Ownership of To-Do / Issue | ✅ | ✅ (Own Teams) | ❌ (Cannot own) |
| Start / Facilitate Meeting | ✅ | ✅ (Own Teams) | ❌ (Can only join) |
| Advance Agenda / End Meeting | Facilitator Only | Facilitator Only | ❌ |
| Submit Meeting Rating (Conclude phase) | ✅ (If Attending) | ✅ (If Attending) | ❌ (Excluded) |

*Enforcement Note: Server rejects unauthorized actions with HTTP 403 Forbidden or HTTP 404 Not Found for foreign teams.*

---

## 5. Strict Business Rules & Mathematical Definitions

### 5.1 Time & Week Boundaries
- **Week Definition**: Monday 00:00:00 to Sunday 23:59:59 in `America/Chicago`.
- **Week Identifier (`week_start`)**: Calendar date of Monday in `YYYY-MM-DD`.
- **Today**: Calendar date of `APP_NOW` in `America/Chicago`.
- **Last Closed Week**: The full Monday–Sunday week immediately preceding the current week of `APP_NOW`.
- **Current Week**: The Monday–Sunday week containing `APP_NOW`.

### 5.2 Measurable Status
- Compare week's numeric score against target goal:
  - `at_least(V)`: Score $\ge V \implies \text{on\_track}$, else $\text{off\_track}$.
  - `at_most(V)`: Score $\le V \implies \text{on\_track}$, else $\text{off\_track}$.
  - `between(min, max)`: $\text{min} \le \text{Score} \le \text{max} \implies \text{on\_track}$, else $\text{off\_track}$.
  - `exactly(V)`: Score $= V \implies \text{on\_track}$, else $\text{off\_track}$.
- **Boundary Rule**: Exact boundary values are always `on_track`.
- **Missing Score Rule**:
  - Closed week with no score $\implies \mathbf{off\_track}$.
  - Current week with no score $\implies \mathbf{pending}$.

### 5.3 To-Do Completion Rate
- Formula: $\dfrac{\text{To-Dos done by end of week}}{\text{To-Dos due in that week}}$
- **Criteria**:
  - A To-Do is considered "done by end of week" if $\text{done\_at} \le \text{Sunday 23:59:59}$ of that due week in Chicago time.
  - Done after the due week ends counts as **not done** for that week's completion rate.
  - Zero To-Dos due in a week $\implies \mathbf{null}$ (no rate).
- **Target**: Exactly $90\%$ meets target. `meets_target` evaluates true if $\text{exact ratio} \ge 0.90$ (do NOT compare using rounded percentage).
- **Rounding**: `rate_percent` is an integer rounded half up (e.g. $12.5\% \rightarrow 13\%$).

### 5.4 Overdue To-Dos
- A To-Do is overdue if:
  $$\text{done\_at is null} \quad \text{AND} \quad \text{due\_date} < \text{Today}$$
- A To-Do due on Today is **not** overdue.

### 5.5 Rock Status & Progress
- **Status Evaluation**:
  1. If seeded status is `complete` $\implies \mathbf{complete}$.
  2. If seeded status is `off_track` $\implies \mathbf{off\_track}$.
  3. If any unfinished milestone has $\text{due\_date} < \text{Today} \implies \mathbf{off\_track}$.
  4. Otherwise $\implies \mathbf{on\_track}$.
  *(Note: A milestone due on Today is not past due. If a Rock has no milestones, its status equals its seeded status).*
- **Progress Calculation**:
  - Progress $\% = \text{round\_half\_up}\left(\dfrac{\text{Completed Milestones}}{\text{Total Milestones}} \times 100\right)$.
  - If Total Milestones $= 0$: $100\%$ if Rock is `complete`, else $0\%$.

### 5.6 Issue Ordering
1. Higher priority first: Priority $5 \rightarrow 4 \rightarrow 3 \rightarrow 2 \rightarrow 1$.
2. Within same priority: Oldest first ($\text{created\_at}$ ascending).
3. Issues with no priority (priority is null): placed at the very end, ordered by oldest first.

### 5.7 Meeting Rating
- $\text{Average of submitted ratings} = \dfrac{\sum \text{ratings}}{\text{count of submitted ratings}}$.
- Rounded half up to 1 decimal place (e.g. $8.25 \rightarrow 8.3$).
- Attendees who did not submit a rating are excluded from count. If zero attendees rated, rating is $\mathbf{null}$.

### 5.8 Concurrency & Idempotent "Make it an Issue"
- Action creates an issue titled with `"<Measurable Name> (<week_start>)"`, owned by the clicking user, linked to `(measurable_id, week_start)`.
- If an unsolved linked issue already exists for that `(measurable_id, week_start)`, return that existing issue without creating a duplicate.
- Must hold under high-concurrency race conditions (simultaneous clicks from multiple users/threads).
