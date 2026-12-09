import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { readBoundedJson } from "@/lib/bounded-json.mjs";
import { cleanStudentName, hashPassword, normalizeStudentEmail, validateStudentPassword } from "@/lib/student-policy.mjs";
import { setStudentCookie, studentPrivateHeaders } from "@/lib/student-auth";
import { loginRateLimit, recordFailedLogin } from "@/lib/login-rate-limit";

export async function POST(request: NextRequest) {
  try {
    if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return NextResponse.json({ error: "Content-Type must be application/json." }, { status: 415, headers: studentPrivateHeaders });
    }
    const parsed = await readBoundedJson(request, 4 * 1024);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status, headers: studentPrivateHeaders });
    const email = normalizeStudentEmail(parsed.value.email);
    const password = validateStudentPassword(parsed.value.password);
    if (!email) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400, headers: studentPrivateHeaders });
    if (!password.ok) return NextResponse.json({ error: password.error }, { status: 400, headers: studentPrivateHeaders });

    // Sign-ups count against the same per-IP window as logins so the form cannot be spammed.
    const limit = await loginRateLimit(request, `student-signup:${email}`);
    if (limit.limited) {
      return NextResponse.json({ error: "Too many attempts. Please wait before trying again." }, { status: 429, headers: { ...studentPrivateHeaders, "Retry-After": String(limit.retryAfterSeconds) } });
    }
    await recordFailedLogin(limit.key);

    if (await db.student.findUnique({ where: { email }, select: { id: true } })) {
      return NextResponse.json({ error: "An account with this email already exists. Log in instead." }, { status: 409, headers: studentPrivateHeaders });
    }
    const student = await db.student.create({
      data: { email, name: cleanStudentName(parsed.value.name), passwordHash: hashPassword(String(parsed.value.password)) },
      select: { id: true }
    });
    return setStudentCookie(NextResponse.json({ ok: true }, { status: 201, headers: studentPrivateHeaders }), student.id);
  } catch {
    return NextResponse.json({ error: "Sign-up is temporarily unavailable." }, { status: 503, headers: studentPrivateHeaders });
  }
}
