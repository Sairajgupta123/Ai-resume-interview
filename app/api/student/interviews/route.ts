import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readBoundedJson } from "@/lib/bounded-json.mjs";
import { getCurrentStudent, studentPrivateHeaders } from "@/lib/student-auth";
import { createStudentInterview } from "@/lib/student-interviews";
import { buildStudentJobDescription } from "@/lib/student-policy.mjs";
import { isValidInterviewStyle } from "@/lib/interview-style-policy.mjs";

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  NextResponse.json(body, { status, headers: { ...studentPrivateHeaders, ...extra } });

// The student's own interviews, newest first, for the dashboard list and score chart.
export async function GET() {
  const student = await getCurrentStudent();
  if (!student) return json({ error: "Please log in." }, 401);
  const rows = await db.interview.findMany({
    where: { studentId: student.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 100,
    select: { id: true, role: true, status: true, overallScore: true, isPractice: true, practiceFocus: true, durationSeconds: true, createdAt: true }
  });
  return json({
    student,
    interviews: rows.map(row => ({
      ...row,
      practiceFocus: (() => { try { const v = JSON.parse(row.practiceFocus || "[]"); return Array.isArray(v) ? v.filter((t): t is string => typeof t === "string") : []; } catch { return []; } })()
    }))
  });
}

// Starts a new interview from the student's resume text and role.
export async function POST(request: NextRequest) {
  const student = await getCurrentStudent();
  if (!student) return json({ error: "Please log in." }, 401);
  const parsed = await readBoundedJson(request, 60 * 1024);
  if (!parsed.ok) return json({ error: parsed.error }, parsed.status);
  const role = typeof parsed.value.role === "string" ? parsed.value.role.trim() : "";
  const resume = typeof parsed.value.resume === "string" ? parsed.value.resume.trim() : "";
  const pastedJd = typeof parsed.value.jobDescription === "string" ? parsed.value.jobDescription.trim() : "";
  if (role.length < 2 || role.length > 160) return json({ error: "Type the job role you are preparing for (for example: Frontend Developer)." }, 400);
  if (resume.length < 30) return json({ error: "Upload your resume, or paste at least a few lines of it." }, 400);
  if (resume.length > 20_000) return json({ error: "Your resume text is too long. Keep it under 20,000 characters." }, 400);
  if (pastedJd.length > 10_000) return json({ error: "The job description is too long. Keep it under 10,000 characters." }, 400);
  const style = parsed.value.interviewStyle;
  if (style !== undefined && !isValidInterviewStyle(style)) return json({ error: "Choose a valid interviewer style." }, 400);

  // Stops a stuck or scripted client from creating endless unfinished interviews.
  const open = await db.interview.count({ where: { studentId: student.id, status: { in: ["invited", "in_progress"] }, createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } });
  if (open >= 10) return json({ error: "You have several unfinished interviews. Finish or wait a day before starting new ones." }, 429);

  const created = await createStudentInterview({
    student, role, resumeText: resume, jobDescription: buildStudentJobDescription(role, pastedJd),
    interviewStyle: typeof style === "string" ? style : undefined, origin: new URL(request.url).origin
  });
  return json(created, 201);
}
