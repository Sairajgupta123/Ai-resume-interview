import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readBoundedJson } from "@/lib/bounded-json.mjs";
import { getCurrentStudent, studentPrivateHeaders } from "@/lib/student-auth";
import { createStudentInterview } from "@/lib/student-interviews";
import { loadCandidateHistory } from "@/lib/candidate-memory-service";
import { canCreatePractice, pickPracticeTopics, sanitizeTopic } from "@/lib/candidate-memory-policy.mjs";

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...studentPrivateHeaders, ...extra } });

// Starts a focused practice interview on one weak topic. The topic is either named by the
// student (a button next to a weak area) or chosen from their saved results. It reuses the
// resume and role of an earlier interview, so the student does not upload anything again.
export async function POST(request: NextRequest) {
  const student = await getCurrentStudent();
  if (!student) return json({ error: "Please log in." }, 401);
  const parsed = await readBoundedJson(request, 4 * 1024);
  if (!parsed.ok) return json({ error: parsed.error }, parsed.status);

  const fromId = typeof parsed.value.fromInterviewId === "string" ? parsed.value.fromInterviewId : null;
  const source = await db.interview.findFirst({
    where: { studentId: student.id, status: "completed", ...(fromId ? { id: fromId } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { role: true, resumeText: true, jobDescription: true, reportJson: true }
  });
  if (!source) return json({ error: "Finish one interview first. Then I can find your weak topics." }, 409);

  const recent = await db.interview.count({ where: { studentId: student.id, isPractice: true, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
  if (!canCreatePractice(recent)) return json({ error: "You have reached today's practice limit. Try again tomorrow." }, 429);

  let topics: string[] = [];
  const named = sanitizeTopic(parsed.value.topic);
  if (named) {
    topics = [named];
  } else {
    const history = await loadCandidateHistory(student.email);
    const picked = pickPracticeTopics(history?.summary, "mistakes");
    if (picked.ok) topics = picked.topics;
  }
  if (topics.length === 0) {
    // No saved weak topics yet: fall back to the weakest area named in the latest report.
    try {
      const report = JSON.parse(source.reportJson || "{}");
      const fallback = sanitizeTopic(report?.coach?.improvementPlan?.[0]?.topic) || sanitizeTopic(report?.improvementAreas?.[0]);
      if (fallback) topics = [fallback];
    } catch { /* keep topics empty */ }
  }
  if (topics.length === 0) return json({ error: "No weak topic found yet. Pick a topic to practice from your report." }, 400);

  const created = await createStudentInterview({
    student, role: source.role, resumeText: source.resumeText, jobDescription: source.jobDescription,
    interviewStyle: "friendly", practiceFocus: topics, origin: new URL(request.url).origin
  });
  return json({ ...created, topics }, 201);
}
