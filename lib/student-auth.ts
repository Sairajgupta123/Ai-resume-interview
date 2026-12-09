import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Student sign-in cookie. Same idea as the employer cookie in lib/auth.ts, but it
// carries the student's id and is signed under its own label so the two can never be
// swapped for each other.
export const STUDENT_COOKIE = "mzobs_student_session";
export const STUDENT_SESSION_SECONDS = 14 * 24 * 60 * 60;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters.");
  return value;
}

const sign = (payload: string) => createHmac("sha256", secret()).update("student\n" + payload).digest("base64url");

export function createStudentToken(studentId: string, nowMs = Date.now()) {
  const payload = `${studentId}.${nowMs}`;
  return `${payload}.${sign(payload)}`;
}

export function parseStudentToken(token: string | undefined, nowMs = Date.now()): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, issued, signature] = parts;
  const issuedMs = Number(issued);
  if (!id || !Number.isSafeInteger(issuedMs) || issuedMs > nowMs + 60_000 || nowMs - issuedMs > STUDENT_SESSION_SECONDS * 1000) return null;
  const expected = Buffer.from(sign(`${id}.${issued}`));
  const actual = Buffer.from(signature);
  return actual.length === expected.length && timingSafeEqual(actual, expected) ? id : null;
}

export type CurrentStudent = { id: string; email: string; name: string | null };

export async function getCurrentStudent(): Promise<CurrentStudent | null> {
  const jar = await cookies();
  const id = parseStudentToken(jar.get(STUDENT_COOKIE)?.value);
  if (!id) return null;
  return db.student.findUnique({ where: { id }, select: { id: true, email: true, name: true } });
}

export function setStudentCookie(response: NextResponse, studentId: string) {
  response.cookies.set(STUDENT_COOKIE, createStudentToken(studentId), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: STUDENT_SESSION_SECONDS
  });
  return response;
}

export const studentPrivateHeaders = { "Cache-Control": "private, no-store, max-age=0", Pragma: "no-cache" };
