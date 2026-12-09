import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readBoundedJson } from "@/lib/bounded-json.mjs";
import { hashPassword, normalizeStudentEmail, verifyPassword } from "@/lib/student-policy.mjs";
import { setStudentCookie, studentPrivateHeaders } from "@/lib/student-auth";
import { clearLoginFailures, loginRateLimit, recordFailedLogin } from "@/lib/login-rate-limit";

// Same time cost whether or not the email exists, so response time does not reveal accounts.
const DUMMY_HASH = hashPassword("dummy-password-for-timing");

export async function POST(request: NextRequest) {
  try {
    if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415, headers: studentPrivateHeaders });
    }
    const parsed = await readBoundedJson(request, 4 * 1024);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status, headers: studentPrivateHeaders });
    const email = normalizeStudentEmail(parsed.value.email);
    const password = typeof parsed.value.password === "string" ? parsed.value.password : "";
    const invalid = () => NextResponse.json({ error: "Wrong email or password." }, { status: 401, headers: studentPrivateHeaders });
    if (!email || !password || password.length > 128) return invalid();

    const limit = await loginRateLimit(request, `student:${email}`);
    if (limit.limited) {
      return NextResponse.json({ error: "Too many failed attempts. Please wait before trying again." }, { status: 429, headers: { ...studentPrivateHeaders, "Retry-After": String(limit.retryAfterSeconds) } });
    }
    const student = await db.student.findUnique({ where: { email }, select: { id: true, passwordHash: true } });
    const ok = verifyPassword(password, student?.passwordHash ?? DUMMY_HASH) && Boolean(student);
    if (!ok || !student) {
      await recordFailedLogin(limit.key);
      return invalid();
    }
    await clearLoginFailures(limit.key);
    return setStudentCookie(NextResponse.json({ ok: true }, { headers: studentPrivateHeaders }), student.id);
  } catch {
    return NextResponse.json({ error: "Login is temporarily unavailable." }, { status: 503, headers: studentPrivateHeaders });
  }
}
