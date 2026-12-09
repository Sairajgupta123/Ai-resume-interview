import { db } from "@/lib/db";
import { createInvitationToken, hashInvitationToken } from "@/lib/invitation";
import { normalizeInterviewStyle } from "@/lib/interview-style-policy.mjs";
import type { CurrentStudent } from "@/lib/student-auth";

const INVITATION_LIFETIME_MS = 72 * 60 * 60 * 1000;

type NewStudentInterview = {
  student: CurrentStudent;
  role: string;
  resumeText: string;
  jobDescription: string;
  interviewStyle?: string;
  practiceFocus?: string[];
  origin: string;
};

// Creates an ordinary interview, exactly like an employer invitation would, but owned by
// the student. The existing candidate flow (setup, voice, report) then runs unchanged.
// memoryConsentAt is set so the student's results feed their own progress and practice
// topics; the student area tells them this before they start.
export async function createStudentInterview(input: NewStudentInterview) {
  const token = createInvitationToken();
  const now = new Date();
  const practice = Boolean(input.practiceFocus && input.practiceFocus.length > 0);
  const interview = await db.interview.create({
    data: {
      studentId: input.student.id,
      candidateName: input.student.name || input.student.email.split("@")[0],
      candidateEmail: input.student.email,
      role: input.role,
      mode: "recorded",
      interviewStyle: normalizeInterviewStyle(input.interviewStyle),
      isPractice: practice,
      practiceFocus: practice ? JSON.stringify(input.practiceFocus) : null,
      status: "invited",
      resumeText: input.resumeText,
      jobDescription: input.jobDescription,
      invitationTokenHash: hashInvitationToken(token),
      inviteExpiresAt: new Date(now.getTime() + INVITATION_LIFETIME_MS),
      memoryConsentAt: now
    },
    select: { id: true }
  });
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, "");
  const base = configured || input.origin;
  return { id: interview.id, inviteUrl: `${base}/candidate/${interview.id}?token=${token}` };
}
