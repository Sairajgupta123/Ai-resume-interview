import { NextRequest, NextResponse } from "next/server";
import { getCandidateInvitationToken, hasValidCandidateInvitation } from "@/lib/invitation";
import { synthesizeSpeech } from "@/lib/voice-service";
import { MAX_SPEECH_CHARS } from "@/lib/voice-policy.mjs";
import { createAiCallLimiter } from "@/lib/ai-call-limit-policy.mjs";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };
// A 15-minute interview speaks roughly 15-25 questions of 2-4 chunks each, plus replays.
const speakLimiter = createAiCallLimiter({ maxCalls: 160, windowMs: 10 * 60_000 });

// Text-to-speech for one chunk (<= 200 characters) of interviewer speech. The text
// is whatever the client asks to be spoken, so it is length-bounded and only
// available to an active candidate invitation, which keeps this from being an open TTS proxy.
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!(await hasValidCandidateInvitation(id, getCandidateInvitationToken(request, id)))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if ((request.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase() !== "application/json" || !Number.isSafeInteger(declared) || declared > 2048) {
    return NextResponse.json({ error: "Send a short JSON request." }, { status: 400, headers: privateHeaders });
  }
  let text = "";
  try {
    const body: unknown = await request.json();
    text = body && typeof body === "object" && typeof (body as { text?: unknown }).text === "string" ? (body as { text: string }).text.trim() : "";
  } catch {
    return NextResponse.json({ error: "Send valid JSON." }, { status: 400, headers: privateHeaders });
  }
  if (!text || text.length > MAX_SPEECH_CHARS) {
    return NextResponse.json({ error: `Text must be 1-${MAX_SPEECH_CHARS} characters.` }, { status: 400, headers: privateHeaders });
  }
  const limit = speakLimiter.check(id);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many voice requests. Please wait a moment." }, { status: 429, headers: { ...privateHeaders, "Retry-After": String(limit.retryAfterSeconds) } });
  }
  const result = await synthesizeSpeech(text);
  if (!result.ok) {
    // 503 tells the client to fall back to the browser voice.
    return NextResponse.json({ error: "Natural voice is unavailable.", fallback: true }, { status: 503, headers: privateHeaders });
  }
  return new NextResponse(result.audio, { status: 200, headers: { ...privateHeaders, "Content-Type": result.contentType } });
}
