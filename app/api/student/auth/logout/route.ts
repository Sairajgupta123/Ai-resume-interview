import { NextResponse } from "next/server";
import { STUDENT_COOKIE, studentPrivateHeaders } from "@/lib/student-auth";

export async function POST() {
  const response = NextResponse.json({ ok: true }, { headers: studentPrivateHeaders });
  response.cookies.set(STUDENT_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return response;
}
