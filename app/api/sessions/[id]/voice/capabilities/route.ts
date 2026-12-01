import { NextRequest, NextResponse } from "next/server";
import { getCandidateInvitationToken, hasValidCandidateSession } from "@/lib/invitation";
import { getVoiceCapabilities } from "@/lib/voice-service";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

// Tells the interview room which voice features this deployment supports, so the
// UI can choose between the natural server voice and the browser fallback.
export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params;
  if (!(await hasValidCandidateSession(id, getCandidateInvitationToken(request, id)))) {
    return NextResponse.json({ error: "Unauthorized interview session." }, { status: 401, headers: privateHeaders });
  }
  const capabilities = await getVoiceCapabilities();
  // The raw failure reason is for server logs; the candidate only needs to know whether it works.
  return NextResponse.json({ tts: capabilities.tts, stt: capabilities.stt, voice: capabilities.voice, provider: capabilities.provider }, { headers: privateHeaders });
}
