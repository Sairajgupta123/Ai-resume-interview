import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCandidateInvitationToken, hasValidCandidateSession } from "@/lib/invitation";
import { loadCandidateHistory } from "@/lib/candidate-memory-service";
import { MAX_PRACTICE_PER_DAY, calculateJobReadiness, normalizeCandidateEmail } from "@/lib/candidate-memory-policy.mjs";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

// A candidate's own progress across interviews they consented to remember. It is
// scoped to the invite email of THIS interview, requires this interview's valid
// candidate session, and returns aggregates only: no transcripts, answers,
// resumes, reports or other interview IDs.
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  const token = getCandidateInvitationToken(request, id);
  if (!(await hasValidCandidateSession(id, token))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  try {
    const interview = await db.interview.findUnique({
      where: { id },
      select: { candidateEmail: true, memoryConsentAt: true, status: true }
    });
    const email = normalizeCandidateEmail(interview?.candidateEmail);
    if (!interview || !email || !interview.memoryConsentAt) {
      return NextResponse.json({ tracking: false }, { headers: privateHeaders });
    }
    const history = await loadCandidateHistory(email);
    if (!history) return NextResponse.json({ tracking: false }, { headers: privateHeaders });
    const practiceToday = await db.interview.count({
      where: { candidateEmail: email, isPractice: true, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
    });
    return NextResponse.json({
      tracking: true,
      interviewsCompleted: history.interviews.length,
      interviews: history.interviews.map(item => ({
        date: item.createdAt,
        role: item.role,
        overallScore: item.overallScore,
        isPractice: item.isPractice,
        hintsUsed: item._count.hints
      })),
      topics: history.summary.topics,
      weakTopics: history.summary.weakTopics.map(topic => topic.name),
      repeatedWeakTopics: history.summary.repeatedWeak.map(topic => topic.name),
      level: history.level,
      achievements: history.achievements,
      readiness: calculateJobReadiness(history.interviews, history.summary),
      practice: {
        canStart: interview.status === "completed",
        remainingToday: Math.max(0, MAX_PRACTICE_PER_DAY - practiceToday),
        hasWeakTopics: history.summary.weakTopics.length > 0,
        hasRepeatedMistakes: history.summary.repeatedWeak.length > 0
      }
    }, { headers: privateHeaders });
  } catch {
    return NextResponse.json({ error: "Could not load your progress." }, { status: 500, headers: privateHeaders });
  }
}
