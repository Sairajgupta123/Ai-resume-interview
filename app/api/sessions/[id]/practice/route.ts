import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createInvitationToken, getCandidateInvitationToken, hasValidCandidateSession, hashInvitationToken } from "@/lib/invitation";
import { loadCandidateHistory } from "@/lib/candidate-memory-service";
import { canCreatePractice, normalizeCandidateEmail, pickPracticeTopics } from "@/lib/candidate-memory-policy.mjs";
import { isValidInterviewStyle } from "@/lib/interview-style-policy.mjs";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };
const INVITATION_LIFETIME_MS = 72 * 60 * 60 * 1000;
const PRACTICE_ERRORS: Record<string, string> = {
  no_weak_topics: "You have no weak topics yet. Choose a custom skill or retake the interview instead.",
  invalid_custom_skill: "Enter a skill between 2 and 80 characters.",
  unknown_mode: "Choose a valid practice option."
};

// Creates a new focused practice interview for the same candidate, role and job
// description. Requires a completed interview with memory consent, and creates
// only a fresh one-time invitation: it never exposes earlier interview data.
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const token = getCandidateInvitationToken(request, id);
  if (!(await hasValidCandidateSession(id, token))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json" || !Number.isSafeInteger(declared) || declared > 4096) {
    return NextResponse.json({ error: "Send a small JSON practice request." }, { status: 400, headers: privateHeaders });
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a valid JSON practice request." }, { status: 400, headers: privateHeaders });
  }
  if (body.interviewStyle !== undefined && !isValidInterviewStyle(body.interviewStyle)) {
    return NextResponse.json({ error: "Choose a valid interviewer style." }, { status: 400, headers: privateHeaders });
  }

  try {
    const source = await db.interview.findUnique({
      where: { id },
      select: {
        candidateName: true, candidateEmail: true, role: true, mode: true, resumeText: true,
        jobDescription: true, status: true, memoryConsentAt: true, deletionInProgress: true
      }
    });
    const email = normalizeCandidateEmail(source?.candidateEmail);
    if (!source || !email || !source.memoryConsentAt || source.deletionInProgress) {
      return NextResponse.json({ error: "Progress tracking was not enabled for this interview." }, { status: 409, headers: privateHeaders });
    }
    if (source.status !== "completed") {
      return NextResponse.json({ error: "Finish this interview before starting practice." }, { status: 409, headers: privateHeaders });
    }
    const recentPractice = await db.interview.count({
      where: { candidateEmail: email, isPractice: true, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
    });
    if (!canCreatePractice(recentPractice)) {
      return NextResponse.json({ error: "You have reached today's practice limit. Try again tomorrow." }, { status: 429, headers: privateHeaders });
    }
    const history = await loadCandidateHistory(email);
    const picked = pickPracticeTopics(history?.summary, body.mode, body.customSkill);
    if (!picked.ok) {
      return NextResponse.json({ error: PRACTICE_ERRORS[picked.reason] || "Could not start practice." }, { status: 400, headers: privateHeaders });
    }

    const inviteToken = createInvitationToken();
    const now = new Date();
    const practice = await db.interview.create({
      data: {
        candidateName: source.candidateName,
        candidateEmail: email,
        role: source.role,
        mode: source.mode,
        interviewStyle: isValidInterviewStyle(body.interviewStyle) ? body.interviewStyle : (history?.level.recommendedStyle ?? "professional"),
        isPractice: true,
        practiceFocus: picked.topics.length ? JSON.stringify(picked.topics) : null,
        status: "invited",
        resumeText: source.resumeText,
        jobDescription: source.jobDescription,
        invitationTokenHash: hashInvitationToken(inviteToken),
        inviteExpiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS),
        // The candidate already opted in to memory; practice inherits that choice.
        memoryConsentAt: now
      },
      select: { id: true }
    });
    const configuredBase = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
    const base = configuredBase || new URL(request.url).origin;
    return NextResponse.json({
      inviteUrl: `${base}/candidate/${practice.id}?token=${inviteToken}`,
      topics: picked.topics
    }, { status: 201, headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Could not create the practice interview." }, { status: 500, headers: privateHeaders });
  }
}
