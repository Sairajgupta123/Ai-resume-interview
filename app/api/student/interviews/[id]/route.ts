import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentStudent, studentPrivateHeaders } from "@/lib/student-auth";
import { buildStudentReport } from "@/lib/student-policy.mjs";
import { isRestorableInterviewReport } from "@/lib/report-recovery-policy.mjs";

type Context = { params: Promise<{ id: string }> };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: studentPrivateHeaders });

// One finished interview, reshaped for the student report page. The saved report and the
// transcript are read as they are; nothing is re-scored here.
export async function GET(_request: NextRequest, context: Context) {
  const student = await getCurrentStudent();
  if (!student) return json({ error: "Please log in." }, 401);
  const { id } = await context.params;
  const interview = await db.interview.findFirst({
    where: { id, studentId: student.id },
    select: {
      id: true, role: true, status: true, isPractice: true, practiceFocus: true, createdAt: true, durationSeconds: true, reportJson: true,
      messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 400, select: { role: true, content: true } }
    }
  });
  if (!interview) return json({ error: "Interview not found." }, 404);
  if (interview.status !== "completed" || !interview.reportJson) {
    return json({ error: "This interview is not finished yet.", status: interview.status }, 409);
  }
  let report: unknown;
  try {
    report = JSON.parse(interview.reportJson);
    if (!isRestorableInterviewReport(report)) throw new Error("invalid");
  } catch {
    return json({ error: "This report could not be loaded." }, 500);
  }
  const { reportJson: _reportJson, messages, ...meta } = interview;
  return json({ interview: meta, report: buildStudentReport(report, messages) });
}
