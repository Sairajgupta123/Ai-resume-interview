import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isEmployerAuthenticated } from "@/lib/auth";
import { createInvitationToken, hashInvitationToken } from "@/lib/invitation";
import { readBoundedJson } from "@/lib/bounded-json.mjs";

const MAX_REQUEST_BYTES = 40_000;
const INVITATION_LIFETIME_MS = 72 * 60 * 60 * 1000;
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

function requiredText(body: Record<string, unknown>, key: string, maxLength: number) {
  const value = body[key];
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized.length > 0 && normalized.length <= maxLength ? normalized : null;
}

export async function POST(request: NextRequest) {
  // Legacy creation endpoint retained for compatibility. Keep its request
  // handling bounded just like the current employer invitation endpoint.
  if (!(await isEmployerAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: privateHeaders });
  }
  if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ error: "A JSON interview request is required." }, { status: 415, headers: privateHeaders });
  }

  const parsed = await readBoundedJson(request, MAX_REQUEST_BYTES);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status, headers: privateHeaders });
  }

  const body = parsed.value;
  const candidateName = requiredText(body, "candidateName", 160);
  const role = requiredText(body, "role", 160);
  // Resume is optional: the AI interviewer falls back to the job description.
  const resumeRaw = body.resume;
  const resume = typeof resumeRaw === "string" ? resumeRaw.trim() : "";
  const resumeValid = resume.length <= 20_000;
  const jobDescription = requiredText(body, "jobDescription", 16_000);
  const mode = body.mode === "recorded" ? "recorded" : body.mode === "live" || body.mode === undefined ? "live" : null;

  if (!candidateName || !role || !resumeValid || !jobDescription || !mode) {
    return NextResponse.json(
      { error: "Provide a valid candidate name, role, job description (and a resume under 20,000 characters, if provided) and interview format." },
      { status: 400, headers: privateHeaders }
    );
  }

  const candidateToken = createInvitationToken();
  try {
    const interview = await db.interview.create({
      data: {
        candidateName,
        role,
        mode,
        status: "invited",
        resumeText: resume,
        jobDescription,
        invitationTokenHash: hashInvitationToken(candidateToken),
        inviteExpiresAt: new Date(Date.now() + INVITATION_LIFETIME_MS)
      },
      select: { id: true, createdAt: true }
    });
    return NextResponse.json(
      { ...interview, inviteToken: candidateToken },
      { status: 201, headers: privateHeaders }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save interview. Check database setup." },
      { status: 500, headers: privateHeaders }
    );
  }
}

export async function GET(request: NextRequest) {
  if (!(await isEmployerAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: privateHeaders });
  }
  const cursorValue = request.nextUrl.searchParams.get("cursor");
  if (cursorValue !== null && (cursorValue.length < 1 || cursorValue.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(cursorValue))) {
    return NextResponse.json({ error: "Invalid interview page cursor." }, { status: 400, headers: privateHeaders });
  }
  try {
    const rows = await db.interview.findMany({
      // Candidate-initiated practice sessions are not employer interviews.
      where: { isPractice: false },
      take: 101,
      ...(cursorValue ? { cursor: { id: cursorValue }, skip: 1 } : {}),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true, candidateName: true, role: true, mode: true, status: true,
        overallScore: true, recommendation: true, employerDecision: true,
        durationSeconds: true, createdAt: true
      }
    });
    const hasMore = rows.length > 100;
    const interviews = hasMore ? rows.slice(0, 100) : rows;
    const nextCursor = hasMore ? interviews[interviews.length - 1]?.id ?? null : null;
    return NextResponse.json({ interviews, nextCursor, hasMore }, { headers: privateHeaders });
  } catch (failure) {
    // A cursor can become stale if its row is deleted between page requests.
    // Return a recoverable client error rather than exposing a Prisma failure.
    if (cursorValue && failure && typeof failure === "object" && "code" in failure && failure.code === "P2025") {
      return NextResponse.json({ error: "This interview page cursor is no longer available. Refresh the dashboard." }, { status: 400, headers: privateHeaders });
    }
    return NextResponse.json({ error: "Could not load employer interviews." }, { status: 500, headers: privateHeaders });
  }
}