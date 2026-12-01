import { NextRequest, NextResponse } from "next/server";
import { getCandidateInvitationToken, hasValidCandidateInvitation } from "@/lib/invitation";
import { transcribeAudio } from "@/lib/voice-service";
import { isAllowedAudioType, MAX_AUDIO_BYTES } from "@/lib/voice-policy.mjs";
import { createAiCallLimiter } from "@/lib/ai-call-limit-policy.mjs";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };
const transcribeLimiter = createAiCallLimiter({ maxCalls: 60, windowMs: 10 * 60_000 });

// Speech-to-text for one spoken answer. The audio is processed in memory and never
// stored; only the transcript text is returned for the candidate to review and send.
export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!(await hasValidCandidateInvitation(id, getCandidateInvitationToken(request, id)))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > MAX_AUDIO_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "Recording is too long. Keep answers under about two minutes." }, { status: 413, headers: privateHeaders });
  }
  let file: File | null = null;
  try {
    const value = (await request.formData()).get("audio");
    if (value instanceof File) file = value;
  } catch {
    return NextResponse.json({ error: "Send the answer as an audio file." }, { status: 400, headers: privateHeaders });
  }
  if (!file || file.size === 0) return NextResponse.json({ error: "No audio was received." }, { status: 400, headers: privateHeaders });
  if (file.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Recording is too long. Keep answers under about two minutes." }, { status: 413, headers: privateHeaders });
  if (!isAllowedAudioType(file.type)) return NextResponse.json({ error: "Unsupported audio format." }, { status: 415, headers: privateHeaders });
  const limit = transcribeLimiter.check(id);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Too many recordings. Please wait a moment." }, { status: 429, headers: { ...privateHeaders, "Retry-After": String(limit.retryAfterSeconds) } });
  }
  const result = await transcribeAudio(file, file.type);
  if (!result.ok) {
    return NextResponse.json({ error: "We could not transcribe that. You can try again or type your answer.", fallback: true }, { status: result.reason === "rate_limited" ? 429 : 503, headers: privateHeaders });
  }
  return NextResponse.json({ text: result.text, empty: result.text.length === 0 }, { headers: privateHeaders });
}
