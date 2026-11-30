import test from "node:test";
import assert from "node:assert/strict";
import { assessDifficultyTrend, buildDifficultyGuidance } from "../lib/difficulty-policy.mjs";

const weak = "It is used for communication.";
const strong = "I designed and implemented a Redis cache for our API, reduced latency by 40% across 10000 requests because the database was a bottleneck, and tested the alternative approach of a CDN. We chose caching as a trade-off against stale data and measured the risk of failure carefully over several weeks of production monitoring and followed up with load tests. Afterwards I documented the decision, reviewed the dashboards with the team every week, and migrated the remaining endpoints once the numbers stayed stable under real traffic.";

test("no answers starts at moderate difficulty", () => {
  assert.equal(assessDifficultyTrend([]).trend, "start");
  assert.equal(assessDifficultyTrend(undefined).trend, "start");
});
test("repeated vague answers make the next question easier", () => {
  assert.equal(assessDifficultyTrend([weak, weak]).trend, "easier");
  assert.match(buildDifficultyGuidance([weak, weak]), /fundamental/i);
});
test("detailed answers raise difficulty", () => {
  assert.equal(assessDifficultyTrend([strong, strong]).trend, "harder");
  assert.match(buildDifficultyGuidance([strong, strong]), /memorized/i);
});
test("mixed answers keep difficulty steady and only the last three count", () => {
  assert.equal(assessDifficultyTrend([weak, strong, weak]).trend, "steady");
  assert.equal(assessDifficultyTrend([weak, weak, weak, strong, strong]).trend, "harder");
  assert.equal(assessDifficultyTrend([weak, 5, null]).answersConsidered, 1);
});
