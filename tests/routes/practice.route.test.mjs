import test, { after } from "node:test";
import assert from "node:assert/strict";
import { TOKEN, cleanup, cookieFor, tokenHash } from "../helpers/route-test-env.mjs";
import { NextRequest } from "next/server";
import { db } from "../../lib/db.ts";
import { POST } from "../../app/api/sessions/[id]/practice/route.ts";

after(async () => { await db.$disconnect(); cleanup(); });

let seq = 0;
const ctx = id => ({ params: Promise.resolve({ id }) });
function post(id, token, body, headers = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return POST(new NextRequest(`http://localhost/api/sessions/${id}/practice`, {
    method: "POST", body: text,
    headers: { "content-type": "application/json", "content-length": String(text.length), ...(token ? { cookie: cookieFor(id, token) } : {}), ...headers }
  }), ctx(id));
}

async function make({ email = "p@example.com", consent = true, status = "completed", score = 60, topics = [["SQL", 40]], practice = false, withToken = false } = {}) {
  const n = ++seq;
  const row = await db.interview.create({
    data: {
      candidateName: "C", role: "Backend", resumeText: "resume", jobDescription: "job", status, candidateEmail: email,
      memoryConsentAt: consent ? new Date() : null, overallScore: score, isPractice: practice,
      ...(withToken ? { invitationTokenHash: tokenHash(TOKEN + n), inviteExpiresAt: new Date(Date.now() + 86400000) } : {}),
      topicResults: { create: topics.map(([name, s]) => ({ kind: "skill", name, score: s })) }
    }
  });
  return { id: row.id, token: TOKEN + n };
}

test("requires a valid candidate session", async () => {
  const { id } = await make({ withToken: true });
  assert.equal((await post(id, null, { mode: "retake" })).status, 401);
});

test("rejects non-JSON, oversized and malformed bodies", async () => {
  const { id, token } = await make({ withToken: true, email: "q1@example.com" });
  assert.equal((await post(id, token, "{}", { "content-type": "text/plain" })).status, 400);
  assert.equal((await post(id, token, "not json")).status, 400);
  assert.equal((await post(id, token, JSON.stringify({ mode: "x".repeat(5000) }))).status, 400);
  assert.equal((await post(id, token, { mode: "retake", interviewStyle: "evil" })).status, 400);
});

test("needs memory consent and a completed interview", async () => {
  const noConsent = await make({ withToken: true, consent: false, email: "q2@example.com" });
  assert.equal((await post(noConsent.id, noConsent.token, { mode: "retake" })).status, 409);
  const open = await make({ withToken: true, status: "in_progress", email: "q3@example.com" });
  assert.equal((await post(open.id, open.token, { mode: "retake" })).status, 409);
});

test("creates a focused practice interview with a fresh one-time invite", async () => {
  const { id, token } = await make({ withToken: true, email: "q4@example.com" });
  const response = await post(id, token, { mode: "weakest" });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.deepEqual(data.topics, ["SQL"]);
  const practiceId = data.inviteUrl.match(/\/candidate\/([^?]+)\?token=(.+)$/)[1];
  const inviteToken = data.inviteUrl.match(/token=(.+)$/)[1];
  const created = await db.interview.findUnique({ where: { id: practiceId } });
  assert.equal(created.isPractice, true);
  assert.equal(created.status, "invited");
  assert.equal(created.candidateEmail, "q4@example.com");
  assert.deepEqual(JSON.parse(created.practiceFocus), ["SQL"]);
  assert.equal(created.invitationTokenHash, tokenHash(inviteToken));
  assert.notEqual(created.invitationTokenHash, tokenHash(token));
});

test("topic modes without weak topics and bad custom skills are rejected", async () => {
  const strong = await make({ withToken: true, email: "q5@example.com", topics: [["SQL", 90]] });
  assert.equal((await post(strong.id, strong.token, { mode: "weakest" })).status, 400);
  assert.equal((await post(strong.id, strong.token, { mode: "custom", customSkill: "x" })).status, 400);
  assert.equal((await post(strong.id, strong.token, { mode: "nonsense" })).status, 400);
  assert.equal((await post(strong.id, strong.token, { mode: "custom", customSkill: "Redis caching" })).status, 201);
});

test("enforces the daily practice cap", async () => {
  const { id, token } = await make({ withToken: true, email: "q6@example.com" });
  for (let i = 0; i < 3; i++) assert.equal((await post(id, token, { mode: "retake" })).status, 201);
  assert.equal((await post(id, token, { mode: "retake" })).status, 429);
});
