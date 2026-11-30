import { db } from "@/lib/db";
import {
  buildMemoryGuidance, calculateAchievements, calculateLevel, normalizeCandidateEmail, summarizeTopicHistory
} from "@/lib/candidate-memory-policy.mjs";

const HISTORY_INTERVIEW_LIMIT = 12;

// Consented, completed interviews for one invite email, oldest first. Only the
// minimum is selected; no transcripts, resumes or reports are returned.
export async function loadCandidateHistory(rawEmail: string | null | undefined, excludeInterviewId?: string) {
  const email = normalizeCandidateEmail(rawEmail);
  if (!email) return null;
  const rows = await db.interview.findMany({
    where: {
      candidateEmail: email,
      memoryConsentAt: { not: null },
      status: "completed",
      ...(excludeInterviewId ? { id: { not: excludeInterviewId } } : {})
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: HISTORY_INTERVIEW_LIMIT,
    select: {
      id: true, createdAt: true, role: true, overallScore: true, interviewStyle: true, isPractice: true,
      topicResults: { select: { kind: true, name: true, score: true } },
      _count: { select: { hints: true } }
    }
  });
  const interviews = rows.reverse();
  const summary = summarizeTopicHistory(
    interviews.flatMap(interview => interview.topicResults.map(topic => ({ interviewId: interview.id, createdAt: interview.createdAt, ...topic })))
  );
  const completedScores = interviews.map(interview => interview.overallScore).filter((score): score is number => Number.isInteger(score));
  return {
    email,
    interviews,
    summary,
    completedScores,
    level: calculateLevel(completedScores),
    achievements: calculateAchievements(completedScores, summary)
  };
}

// Interviewer guidance built from the candidate's own consented history. Returns
// an empty string when there is no consent, no email or no history.
export async function buildInterviewMemoryGuidance(options: {
  interviewId: string;
  candidateEmail: string | null | undefined;
  practiceFocusJson?: string | null;
}) {
  let practiceFocus: unknown = [];
  if (options.practiceFocusJson) {
    try { practiceFocus = JSON.parse(options.practiceFocusJson); } catch { practiceFocus = []; }
  }
  const history = await loadCandidateHistory(options.candidateEmail, options.interviewId);
  let previousQuestions: string[] = [];
  if (history && history.interviews.length > 0) {
    const recentIds = history.interviews.slice(-2).map(interview => interview.id);
    const asked = await db.interviewMessage.findMany({
      where: { interviewId: { in: recentIds }, role: "assistant" },
      orderBy: { createdAt: "desc" },
      take: 16,
      select: { content: true }
    });
    previousQuestions = asked.map(message => message.content);
  }
  return buildMemoryGuidance({
    summary: history?.summary,
    level: history && history.interviews.length ? history.level : null,
    previousQuestions,
    practiceFocus
  });
}
