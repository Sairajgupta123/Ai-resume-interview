import test, { after } from "node:test";
import assert from "node:assert/strict";
import { TOKEN, cleanup, cookieFor, tokenHash } from "../helpers/route-test-env.mjs";
import { NextRequest } from "next/server";
import { db } from "../../lib/db.ts";
import { GET, PUT } from "../../app/api/sessions/[id]/plan/route.ts";

after(async () => { await db.$disconnect(); cleanup(); });

const plan = [0, 1, 2].map(i => ({ topic: "T" + i, priority: "high", practice: "p" }));
let seq = 0;
async function interview(extra = {}) {
  const n = ++seq;
  return db.interview.create({
    data: {
      candidateName: "C", role: "r", resumeText: "r", jobDescription: "j", status: "completed",
      invitationTokenHash: tokenHash(TOKEN + n), inviteExpiresAt: new Date(Date.now() + 86400000),
      reportJson: JSON.stringify({ coach: { improvementPlan: plan } }), ...extra
    }
  }).then(row => ({ id: row.id, token: TOKEN + n }));
}
const ctx = id => ({ params: Promise.resolve({ id }) });
function req(id, token, method, body) {
  const text = body === undefined ? undefined : JSON.stringify(body);
  return new NextRequest(`http://localhost/api/sessions/${id}/plan`, {
    method,
    headers: { ...(token ? { cookie: cookieFor(id, token) } : {}), ...(text ? { "content-type": "application/json", "content-length": String(text.length) } : {}) },
    body: text
  });
}

test("rejects requests without a valid candidate session", async () => {
  const { id } = await interview();
  assert.equal((await GET(req(id, null, "GET"), ctx(id))).status, 401);
  assert.equal((await PUT(req(id, null, "PUT", { itemIndex: 0, done: true }), ctx(id))).status, 401);
  assert.equal((await GET(req(id, "wrong-token".padEnd(40, "z"), "GET"), ctx(id))).status, 401);
});

test("ticking is saved, idempotent and reversible", async () => {
  const { id, token } = await interview();
  assert.deepEqual(await (await GET(req(id, token, "GET"), ctx(id))).json(), { done: [], completed: 0, total: 3, percent: 0 });
  await PUT(req(id, token, "PUT", { itemIndex: 1, done: true }), ctx(id));
  const again = await PUT(req(id, token, "PUT", { itemIndex: 1, done: true }), ctx(id));
  assert.equal(again.status, 200);
  assert.deepEqual((await again.json()).done, [1]);
  assert.equal(await db.planItemCompletion.count({ where: { interviewId: id } }), 1);
  const undone = await PUT(req(id, token, "PUT", { itemIndex: 1, done: false }), ctx(id));
  assert.deepEqual((await undone.json()).done, []);
});

test("rejects out-of-range indexes and non-boolean done", async () => {
  const { id, token } = await interview();
  for (const itemIndex of [3, -1, 1.5, "0"]) {
    assert.equal((await PUT(req(id, token, "PUT", { itemIndex, done: true }), ctx(id))).status, 400);
  }
  assert.equal((await PUT(req(id, token, "PUT", { itemIndex: 0, done: "yes" }), ctx(id))).status, 400);
  assert.equal(await db.planItemCompletion.count({ where: { interviewId: id } }), 0);
});

test("requires a JSON body and a completed interview", async () => {
  const { id, token } = await interview();
  const notJson = new NextRequest(`http://localhost/api/sessions/${id}/plan`, { method: "PUT", headers: { cookie: cookieFor(id, token), "content-type": "text/plain", "content-length": "2" }, body: "{}" });
  assert.equal((await PUT(notJson, ctx(id))).status, 400);
  const open = await interview({ status: "in_progress" });
  assert.equal((await PUT(req(open.id, open.token, "PUT", { itemIndex: 0, done: true }), ctx(open.id))).status, 409);
});

test("one candidate cannot tick items on another interview", async () => {
  const a = await interview();
  const b = await interview();
  const response = await PUT(req(b.id, a.token, "PUT", { itemIndex: 0, done: true }), ctx(b.id));
  assert.equal(response.status, 401);
  assert.equal(await db.planItemCompletion.count({ where: { interviewId: b.id } }), 0);
});
