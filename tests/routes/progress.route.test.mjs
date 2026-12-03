import test, { after } from "node:test";
import assert from "node:assert/strict";
import { TOKEN, cleanup, cookieFor, tokenHash } from "../helpers/route-test-env.mjs";
import { NextRequest } from "next/server";
import { db } from "../../lib/db.ts";
import { GET } from "../../app/api/sessions/[id]/progress/route.ts";

after(async () => { await db.$disconnect(); cleanup(); });

let seq = 0;
const ctx = id => ({ params: Promise.resolve({ id }) });
const get = (id, token) => GET(new NextRequest(`http://localhost/api/sessions/${id}/progress`, { headers: token ? { cookie: cookieFor(id, token) } : {} }), ctx(id));

async function make({ email, score, practice = false, consent = true, withToken = false, topics = [] }) {
  const n = ++seq;
  const row = await db.interview.create({
    data: {
      candidateName: "C", role: "r", resumeText: "r", jobDescription: "j", status: "completed",
      candidateEmail: email, memoryConsentAt: consent ? new Date() : null, overallScore: score, isPractice: practice,
      createdAt: new Date(Date.now() - (100 - n) * 60000),
      ...(withToken ? { invitationTokenHash: tokenHash(TOKEN + n), inviteExpiresAt: new Date(Date.now() + 86400000) } : {}),
      topicResults: { create: topics.map(([name, s]) => ({ kind: "skill", name, score: s })) }
    }
  });
  return { id: row.id, token: TOKEN + n };
}

test("requires this interview's candidate session", async () => {
  const { id } = await make({ email: "a@example.com", score: 70, withToken: true });
  assert.equal((await get(id, null)).status, 401);
  assert.equal((await get(id, "nope".padEnd(40, "z"))).status, 401);
});

test("reports tracking off without memory consent", async () => {
  const { id, token } = await make({ email: "b@example.com", score: 70, consent: false, withToken: true });
  assert.deepEqual(await (await get(id, token)).json(), { tracking: false });
});

test("returns aggregates, level, weak topics and readiness for consenting candidates", async () => {
  const email = "c@example.com";
  await make({ email, score: 62, topics: [["SQL", 45], ["APIs", 72]] });
  await make({ email, score: 70, topics: [["SQL", 45], ["APIs", 72]] });
  const { id, token } = await make({ email, score: 78, withToken: true, topics: [["SQL", 45], ["APIs", 90]] });
  const response = await get(id, token);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const data = await response.json();
  assert.equal(data.tracking, true);
  assert.equal(data.interviewsCompleted, 3);
  assert.deepEqual(data.weakTopics, ["SQL"]);
  assert.deepEqual(data.repeatedWeakTopics, ["SQL"]);
  assert.equal(data.readiness.ready, true);
  assert.equal(data.readiness.fullInterviews, 3);
  assert.deepEqual(data.readiness.focusAreas, ["SQL"]);
  assert.equal(data.practice.canStart, true);
  assert.equal(data.practice.remainingToday, 3);
  // Aggregates only: nothing that identifies other interviews or their content.
  assert.equal(JSON.stringify(data).includes("resumeText"), false);
  assert.equal(data.interviews.every(item => !("id" in item)), true);
});

test("does not mix in other candidates' history", async () => {
  await make({ email: "d@example.com", score: 95, topics: [["Other", 95]] });
  const { id, token } = await make({ email: "e@example.com", score: 70, withToken: true, topics: [["Mine", 70]] });
  const data = await (await get(id, token)).json();
  assert.equal(data.interviewsCompleted, 1);
  assert.deepEqual(data.topics.map(topic => topic.name), ["Mine"]);
  assert.equal(data.readiness.ready, false);
});

test("practice sessions do not count towards readiness", async () => {
  const email = "f@example.com";
  await make({ email, score: 70 });
  await make({ email, score: 99, practice: true });
  const { id, token } = await make({ email, score: 99, practice: true, withToken: true });
  const data = await (await get(id, token)).json();
  assert.equal(data.readiness.ready, false);
  assert.equal(data.readiness.fullInterviews, 1);
});
