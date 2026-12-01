import { test, expect } from "@playwright/test";

/**
 * Fixture & Clock Strategy Note:
 * - Clock Strategy: Both server and clients adhere to a deterministic clock anchored at APP_NOW (2026-11-11T15:00:00Z).
 *   The server owns meeting elapsed time calculations based on section_started_at in UTC.
 * - Multi-Browser Fixture: Uses two isolated BrowserContext instances (Browser A: Facilitator, Browser B: Attendee).
 *   Simulates separate real users via localStorage 'altri_user_id'. Real-time state synchronization is validated over WebSockets.
 */

test("Two browsers in the same Level 10 meeting: facilitator advances agenda and second browser follows", async ({ browser }) => {
  // 1. Setup Facilitator (Browser A - Blake Brooks u2)
  const contextA = await browser.newContext();
  const pageA = await contextA.newPage();
  await pageA.addInitScript(() => {
    localStorage.setItem("altri_user_id", "u2");
  });

  // 2. Setup Attendee (Browser B - Dana Diaz u4)
  const contextB = await browser.newContext();
  const pageB = await contextB.newPage();
  await pageB.addInitScript(() => {
    localStorage.setItem("altri_user_id", "u4");
  });

  // 3. Facilitator navigates to meetings page for team_lead
  await pageA.goto("/meetings/team_lead");

  // Wait for page to finish loading (either active meeting or Start button)
  const startButton = pageA.getByRole("button", { name: /Start Level 10 Meeting/i });
  const scorecardTab = pageA.getByText("1. Scorecard");
  await Promise.race([
    startButton.waitFor({ state: "visible", timeout: 5000 }).catch(() => {}),
    scorecardTab.waitFor({ state: "visible", timeout: 5000 }).catch(() => {}),
  ]);

  if (await startButton.isVisible()) {
    await startButton.click();
  }

  // Verify Browser A is in Scorecard section
  await expect(scorecardTab).toBeVisible();

  // 4. Attendee navigates to the same meeting in Browser B
  await pageB.goto("/meetings/team_lead");
  await expect(pageB.getByText("1. Scorecard")).toBeVisible();

  // 5. Facilitator advances agenda to IDS
  const nextIdsBtn = pageA.getByRole("button", { name: /Next: IDS/i });
  await expect(nextIdsBtn).toBeVisible();
  await nextIdsBtn.click();

  // 6. Verify Second Browser (Browser B) automatically follows to IDS without refreshing
  await expect(pageB.getByText("Agenda Step 2: Work the issues list in priority order")).toBeVisible({ timeout: 5000 });
  await expect(pageB.getByRole("heading", { name: /Issues \(IDS/i })).toBeVisible();

  // 7. Facilitator advances agenda to Conclude
  const nextConcludeBtn = pageA.getByRole("button", { name: /Next: Conclude/i });
  await expect(nextConcludeBtn).toBeVisible();
  await nextConcludeBtn.click();

  // 8. Verify Second Browser automatically follows to Conclude
  await expect(pageB.getByRole("heading", { name: /Meeting Conclusion & Rating/i })).toBeVisible({ timeout: 5000 });

  // 9. Attendee (Browser B) submits rating '9'
  const rateButton = pageB.getByRole("button", { name: "9", exact: true });
  await rateButton.click();

  // 10. Facilitator (Browser A) observes Attendee's rating update live
  await expect(pageA.getByText("Dana Diaz:")).toBeVisible({ timeout: 5000 });
  await expect(pageA.getByText("9/10")).toBeVisible();

  // 11. Facilitator ends the meeting and both browsers see the Meeting Summary
  const endBtn = pageA.getByRole("button", { name: /End Meeting/i });
  await expect(endBtn).toBeVisible();
  await endBtn.click();
  await expect(pageA.getByRole("heading", { name: /Meeting Summary/i })).toBeVisible({ timeout: 5000 });
  await expect(pageB.getByRole("heading", { name: /Meeting Summary/i })).toBeVisible({ timeout: 5000 });

  // Clean up contexts
  await contextA.close();
  await contextB.close();
});
