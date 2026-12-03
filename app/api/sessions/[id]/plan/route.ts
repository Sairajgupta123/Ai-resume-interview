import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCandidateInvitationToken, hasValidCandidateSession } from "@/lib/invitation";
import { isValidPlanIndex, readPlanLength, summarizePlanProgress } from "@/lib/plan-progress-policy.mjs";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

async function loadProgress(id: string, planLength: number) {
  const rows = await db.planItemCompletion.findMany({ where: { interviewId: id }, select: { itemIndex: true } });
  return summarizePlanProgress(rows.map(row => row.itemIndex), planLength);
}

// Candidate-only: which improvement-plan items this candidate has ticked off.
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!(await hasValidCandidateSession(id, getCandidateInvitationToken(request, id)))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  try {
    const interview = await db.interview.findUnique({ where: { id }, select: { reportJson: true, status: true } });
    if (!interview || interview.status !== "completed") return NextResponse.json({ error: "No report yet." }, { status: 409, headers: privateHeaders });
    return NextResponse.json(await loadProgress(id, readPlanLength(interview.reportJson)), { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Could not load your plan progress." }, { status: 500, headers: privateHeaders });
  }
}

// Tick or untick one plan item. Idempotent: repeating a request changes nothing.
export async function PUT(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!(await hasValidCandidateSession(id, getCandidateInvitationToken(request, id)))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json" || !Number.isSafeInteger(declared) || declared > 512) {
    return NextResponse.json({ error: "Send a small JSON request." }, { status: 400, headers: privateHeaders });
  }
  let body: { itemIndex?: unknown; done?: unknown };
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
    body = parsed as typeof body;
  } catch {
    return NextResponse.json({ error: "Send a valid JSON request." }, { status: 400, headers: privateHeaders });
  }
  if (typeof body.done !== "boolean") return NextResponse.json({ error: "Say whether the item is done." }, { status: 400, headers: privateHeaders });
  try {
    const interview = await db.interview.findUnique({ where: { id }, select: { reportJson: true, status: true, deletionInProgress: true } });
    if (!interview || interview.status !== "completed" || interview.deletionInProgress) {
      return NextResponse.json({ error: "No report yet." }, { status: 409, headers: privateHeaders });
    }
    const planLength = readPlanLength(interview.reportJson);
    if (!isValidPlanIndex(body.itemIndex, planLength)) {
      return NextResponse.json({ error: "That plan item does not exist." }, { status: 400, headers: privateHeaders });
    }
    const itemIndex = body.itemIndex as number;
    if (body.done) {
      await db.planItemCompletion.upsert({
        where: { interviewId_itemIndex: { interviewId: id, itemIndex } },
        create: { interviewId: id, itemIndex },
        update: {}
      });
    } else {
      await db.planItemCompletion.deleteMany({ where: { interviewId: id, itemIndex } });
    }
    return NextResponse.json(await loadProgress(id, planLength), { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Could not save your plan progress." }, { status: 500, headers: privateHeaders });
  }
}
