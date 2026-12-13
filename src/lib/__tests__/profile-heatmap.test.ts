import assert from "node:assert/strict";
import {
  buildContributionHeatmap,
  toUtcDateKey,
  type ContributionEventInput,
} from "../profile-data";

function run() {
  const referenceDate = new Date("2026-12-13T12:00:00Z");

  const events: ContributionEventInput[] = [
    // Inside 6-month window (2026-06-13 to 2026-12-13)
    { type: "recipe_created", date: new Date("2026-06-13T08:00:00Z") },
    { type: "version_commit", date: new Date("2026-11-28T10:00:00Z") },
    { type: "version_commit", date: new Date("2026-11-28T15:30:00Z") },
    { type: "bake_log", date: new Date("2026-11-28T19:00:00Z") },
    { type: "recipe_created", date: new Date("2026-12-13T09:00:00Z") },
    // Outside 6-month window (too old or in the future)
    { type: "recipe_created", date: new Date("2026-06-12T23:59:59Z") },
    { type: "bake_log", date: new Date("2026-12-14T00:00:01Z") },
  ];

  const heatmap = buildContributionHeatmap(events, referenceDate);

  assert.equal(heatmap.totalContributions, 5);
  assert.equal(heatmap.recipesCreatedCount, 2);
  assert.equal(heatmap.versionsCommittedCount, 2);
  assert.equal(heatmap.bakeLogsCount, 1);
  assert.equal(heatmap.activeDaysCount, 3);

  // Every week must have exactly 7 days
  assert.ok(heatmap.weeks.length >= 26 && heatmap.weeks.length <= 28);
  for (const week of heatmap.weeks) {
    assert.equal(week.length, 7);
  }

  const allDays = heatmap.weeks.flat();
  const nov28 = allDays.find((d) => d.dateKey === "2026-11-28");
  assert.ok(nov28, "2026-11-28 should exist in the 6-month grid");
  assert.equal(nov28.total, 3);
  assert.equal(nov28.versionsCount, 2);
  assert.equal(nov28.bakeLogsCount, 1);
  assert.equal(nov28.recipesCount, 0);
  assert.equal(nov28.level, 3);
  assert.equal(nov28.isFuture, false);
  assert.equal(nov28.isOutOfRange, false);

  const dec13 = allDays.find((d) => d.dateKey === toUtcDateKey(referenceDate));
  assert.ok(dec13, "Reference date should exist in grid");
  assert.equal(dec13.total, 1);
  assert.equal(dec13.level, 1);
  assert.equal(dec13.isFuture, false);

  const dec14 = allDays.find((d) => d.dateKey === "2026-12-14");
  if (dec14) {
    assert.equal(dec14.isFuture, true);
    assert.equal(dec14.total, 0);
  }

  const jun12 = allDays.find((d) => d.dateKey === "2026-06-12");
  if (jun12) {
    assert.equal(jun12.isOutOfRange, true);
    assert.equal(jun12.total, 0);
  }

  assert.ok(heatmap.monthLabels.length >= 6, "Should have at least 6 month labels");

  console.log("All profile heatmap tests passed!");
}

run();
