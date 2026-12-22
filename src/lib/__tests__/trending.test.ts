import assert from "node:assert/strict";
import {
  computeTrendingScore,
  getTrendingWindowStart,
  hasRequiredTrendingSignal,
  normalizeTrendingPeriod,
  normalizeTrendingSort,
  rankTrendingCandidates,
  TRENDING_WEIGHTS,
  type TrendingCandidate,
} from "../trending";

function run() {
  // 1. Normalization of URL params
  assert.equal(normalizeTrendingPeriod(undefined), "7d");
  assert.equal(normalizeTrendingPeriod(""), "7d");
  assert.equal(normalizeTrendingPeriod("invalid"), "7d");
  assert.equal(normalizeTrendingPeriod("7d"), "7d");
  assert.equal(normalizeTrendingPeriod("30D"), "30d");
  assert.equal(normalizeTrendingPeriod(" all "), "all");

  assert.equal(normalizeTrendingSort(undefined), "trending");
  assert.equal(normalizeTrendingSort("unknown"), "trending");
  assert.equal(normalizeTrendingSort("likes"), "likes");
  assert.equal(normalizeTrendingSort("FORKS"), "forks");
  assert.equal(normalizeTrendingSort("bakes"), "bakes");
  assert.equal(normalizeTrendingSort("comments"), "comments");

  // 2. Window start calculation
  const fixedNow = new Date("2026-12-22T12:00:00.000Z");
  assert.equal(getTrendingWindowStart("all", fixedNow), null);
  assert.equal(
    getTrendingWindowStart("7d", fixedNow)?.toISOString(),
    "2026-12-15T12:00:00.000Z"
  );
  assert.equal(
    getTrendingWindowStart("30d", fixedNow)?.toISOString(),
    "2026-11-22T12:00:00.000Z"
  );

  // 3. Composite score math
  assert.equal(
    computeTrendingScore({ likes: 3, forks: 2, bakes: 1, comments: 4 }),
    3 * TRENDING_WEIGHTS.likes +
      2 * TRENDING_WEIGHTS.forks +
      1 * TRENDING_WEIGHTS.bakes +
      4 * TRENDING_WEIGHTS.comments
  );
  assert.equal(
    computeTrendingScore({ likes: 0, forks: 0, bakes: 0, comments: 0 }),
    0
  );
  // Negative/NaN counts are clamped safely to 0
  assert.equal(
    computeTrendingScore({ likes: -5, forks: Number.NaN, bakes: 0, comments: 0 }),
    0
  );

  // 4. Zero-signal exclusion
  assert.equal(
    hasRequiredTrendingSignal(
      { likes: 0, forks: 0, bakes: 0, comments: 0 },
      "trending"
    ),
    false
  );
  assert.equal(
    hasRequiredTrendingSignal(
      { likes: 0, forks: 0, bakes: 1, comments: 0 },
      "trending"
    ),
    true
  );
  assert.equal(
    hasRequiredTrendingSignal(
      { likes: 5, forks: 0, bakes: 0, comments: 0 },
      "forks"
    ),
    false
  );
  assert.equal(
    hasRequiredTrendingSignal(
      { likes: 0, forks: 1, bakes: 0, comments: 0 },
      "forks"
    ),
    true
  );

  // 5. Ranking with strict exclusion of newly created recipes with 0 signals
  const candidates: TrendingCandidate[] = [
    {
      id: "brand-new-no-activity",
      contentLocale: "pt",
      updatedAt: "2026-12-22T11:59:00.000Z",
      totalLikesCount: 0,
      signals: { likes: 0, forks: 0, bakes: 0, comments: 0 },
    },
    {
      id: "only-likes",
      contentLocale: "pt",
      updatedAt: "2026-12-20T10:00:00.000Z",
      totalLikesCount: 10,
      signals: { likes: 4, forks: 0, bakes: 0, comments: 0 }, // score = 8
    },
    {
      id: "forked-and-baked",
      contentLocale: "en",
      updatedAt: "2026-12-19T10:00:00.000Z",
      totalLikesCount: 2,
      signals: { likes: 1, forks: 2, bakes: 1, comments: 0 }, // score = 2 + 10 + 4 = 16
    },
    {
      id: "commented-recipe",
      contentLocale: "pt",
      updatedAt: "2026-12-21T10:00:00.000Z",
      totalLikesCount: 1,
      signals: { likes: 0, forks: 0, bakes: 0, comments: 3 }, // score = 9
    },
  ];

  const rankedComposite = rankTrendingCandidates(candidates, {
    sort: "trending",
    preferredLocale: "pt",
  });
  assert.deepEqual(
    rankedComposite.map((c) => c.id),
    ["forked-and-baked", "commented-recipe", "only-likes"]
  );
  assert.equal(
    rankedComposite.some((c) => c.id === "brand-new-no-activity"),
    false
  );

  // 6. Specific criteria filter out recipes with 0 in that criterion
  const rankedForks = rankTrendingCandidates(candidates, { sort: "forks" });
  assert.deepEqual(
    rankedForks.map((c) => c.id),
    ["forked-and-baked"]
  );

  const rankedComments = rankTrendingCandidates(candidates, {
    sort: "comments",
  });
  assert.deepEqual(
    rankedComments.map((c) => c.id),
    ["commented-recipe"]
  );

  const rankedLikes = rankTrendingCandidates(candidates, { sort: "likes" });
  assert.deepEqual(
    rankedLikes.map((c) => c.id),
    ["only-likes", "forked-and-baked"]
  );

  // 7. Tie-breaking: composite -> preferredLocale -> totalLikesCount -> updatedAt
  const tieCandidates: TrendingCandidate[] = [
    {
      id: "en-older",
      contentLocale: "en",
      updatedAt: "2026-12-18T10:00:00.000Z",
      totalLikesCount: 5,
      signals: { likes: 2, forks: 0, bakes: 0, comments: 0 }, // score = 4
    },
    {
      id: "pt-newer",
      contentLocale: "pt",
      updatedAt: "2026-12-21T10:00:00.000Z",
      totalLikesCount: 2,
      signals: { likes: 2, forks: 0, bakes: 0, comments: 0 }, // score = 4
    },
    {
      id: "pt-higher-total-likes",
      contentLocale: "pt",
      updatedAt: "2026-12-19T10:00:00.000Z",
      totalLikesCount: 20,
      signals: { likes: 2, forks: 0, bakes: 0, comments: 0 }, // score = 4
    },
  ];

  const rankedTiePt = rankTrendingCandidates(tieCandidates, {
    sort: "trending",
    preferredLocale: "pt",
  });
  assert.deepEqual(
    rankedTiePt.map((c) => c.id),
    ["pt-higher-total-likes", "pt-newer", "en-older"]
  );

  console.log("All trending ranking tests passed!");
}

run();
