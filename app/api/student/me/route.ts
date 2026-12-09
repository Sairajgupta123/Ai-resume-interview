import { NextResponse } from "next/server";
import { getCurrentStudent, studentPrivateHeaders } from "@/lib/student-auth";

export async function GET() {
  const student = await getCurrentStudent();
  if (!student) return NextResponse.json({ error: "Please log in." }, { status: 401, headers: studentPrivateHeaders });
  return NextResponse.json({ student }, { headers: studentPrivateHeaders });
}
