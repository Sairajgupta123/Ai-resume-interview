import { NextRequest, NextResponse } from "next/server";
import { getCurrentStudent, studentPrivateHeaders } from "@/lib/student-auth";
import { extractResumeText, RESUME_MAX_FILE_BYTES } from "@/lib/resume-text";

export const runtime = "nodejs";

// Reads a resume file and returns its text so the student can check it before starting.
export async function POST(request: NextRequest) {
  if (!(await getCurrentStudent())) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: studentPrivateHeaders });
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > RESUME_MAX_FILE_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "Resume file is too large. Upload a file under 5 MB." }, { status: 413, headers: studentPrivateHeaders });
  }
  let file: File | null = null;
  try {
    const value = (await request.formData()).get("file");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json({ error: "Upload the resume as a file." }, { status: 400, headers: studentPrivateHeaders });
  }
  if (!file) return NextResponse.json({ error: "Choose a resume file to upload." }, { status: 400, headers: studentPrivateHeaders });
  const result = await extractResumeText(file);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status, headers: studentPrivateHeaders });
  return NextResponse.json({ text: result.text, truncated: result.truncated }, { headers: studentPrivateHeaders });
}
