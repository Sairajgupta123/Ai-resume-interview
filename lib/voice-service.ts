import { audioExtension, classifyTtsError, cleanTranscript, MAX_SPEECH_CHARS, type TtsErrorReason } from "@/lib/voice-policy.mjs";

// Modular voice layer. Today the only server-side provider is Groq (Orpheus TTS and
// Whisper STT, OpenAI-compatible audio endpoints). Routes depend on this module only,
// so another provider can be added here without touching the interview system.
// Credentials stay on the server; the browser never sees them.

export type VoiceCapabilities = {
  provider: "groq" | "none";
  tts: boolean;
  stt: boolean;
  voice: string | null;
  ttsReason?: TtsErrorReason;
};

type SpeechResult =
  | { ok: true; audio: ArrayBuffer; contentType: string }
  | { ok: false; reason: TtsErrorReason | "text_too_long" | "disabled" };

const TTS_TIMEOUT_MS = 20_000;
const STT_TIMEOUT_MS = 30_000;
const PROBE_OK_TTL_MS = 10 * 60_000;
const PROBE_FAIL_TTL_MS = 60_000;

function resolveProvider(): "groq" | "none" {
  const configured = (process.env.VOICE_PROVIDER || "auto").toLowerCase();
  if (configured === "none") return "none";
  const base = process.env.LLM_API_URL || "";
  if (configured === "groq" || (configured === "auto" && base.includes("api.groq.com"))) return "groq";
  return "none";
}

// The voice provider may use its own key (VOICE_API_KEY), for example when the speech
// model's terms were accepted in a different provider organization than the chat key's.
function voiceApiKey() {
  return process.env.VOICE_API_KEY?.trim() || process.env.XAI_API_KEY || "";
}

function audioBase() {
  return (process.env.LLM_API_URL || "https://api.groq.com/openai/v1/chat/completions").replace(/\/chat\/completions\/?$/, "");
}

const ttsModel = () => process.env.VOICE_TTS_MODEL || "canopylabs/orpheus-v1-english";
const ttsVoice = () => process.env.VOICE_TTS_VOICE || "hannah";
const sttModel = () => process.env.VOICE_STT_MODEL || "whisper-large-v3-turbo";

export async function synthesizeSpeech(text: string): Promise<SpeechResult> {
  if (resolveProvider() !== "groq" || !voiceApiKey()) return { ok: false, reason: "disabled" };
  const input = text.trim();
  if (!input || input.length > MAX_SPEECH_CHARS) return { ok: false, reason: "text_too_long" };
  try {
    const response = await fetch(`${audioBase()}/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${voiceApiKey()}` },
      body: JSON.stringify({ model: ttsModel(), voice: ttsVoice(), input, response_format: "wav" }),
      cache: "no-store",
      signal: AbortSignal.timeout(TTS_TIMEOUT_MS)
    });
    if (!response.ok) {
      const reason = classifyTtsError(response.status, await response.text().catch(() => ""));
      return { ok: false, reason };
    }
    return { ok: true, audio: await response.arrayBuffer(), contentType: response.headers.get("content-type") || "audio/wav" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

let probe: { capabilities: VoiceCapabilities; at: number; ttl: number } | null = null;
let loggedProbeFailure = false;

// Capability probe: a real one-word synthesis, cached, so the UI knows whether the
// natural voice works before the interview starts. Failures are cached briefly.
export async function getVoiceCapabilities(): Promise<VoiceCapabilities> {
  const provider = resolveProvider();
  if (provider === "none" || !voiceApiKey()) {
    return { provider: "none", tts: false, stt: false, voice: null };
  }
  if (probe && Date.now() - probe.at < probe.ttl) return probe.capabilities;
  const result = await synthesizeSpeech("Hello.");
  const capabilities: VoiceCapabilities = {
    provider,
    tts: result.ok,
    stt: true,
    voice: result.ok ? ttsVoice() : null,
    ...(result.ok ? {} : { ttsReason: result.reason as TtsErrorReason })
  };
  probe = { capabilities, at: Date.now(), ttl: result.ok ? PROBE_OK_TTL_MS : PROBE_FAIL_TTL_MS };
  if (!result.ok && !loggedProbeFailure) {
    loggedProbeFailure = true;
    console.error(JSON.stringify({
      event: "voice_tts_unavailable",
      reason: result.reason,
      hint: result.reason === "terms_not_accepted"
        ? "Accept the model terms for the TTS model in the provider console (Groq playground), then restart or wait 1 minute."
        : "Check VOICE_TTS_MODEL / VOICE_TTS_VOICE and the provider key."
    }));
  }
  return capabilities;
}

export async function transcribeAudio(file: Blob, mimeType: string): Promise<{ ok: true; text: string } | { ok: false; reason: "disabled" | "unavailable" | "rate_limited" }> {
  if (resolveProvider() !== "groq" || !voiceApiKey()) return { ok: false, reason: "disabled" };
  try {
    const form = new FormData();
    form.append("file", file, `answer.${audioExtension(mimeType)}`);
    form.append("model", sttModel());
    form.append("response_format", "verbose_json");
    // No forced language: candidates may answer in English or Hinglish. The prompt biases
    // Whisper toward Roman-script output instead of Devanagari.
    form.append("prompt", "Interview answer in English or Hinglish (Hindi in Roman script). Example: Maine ye project React aur Node mein banaya tha, usme sabse mushkil part database design tha.");
    form.append("temperature", "0");
    const response = await fetch(`${audioBase()}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${voiceApiKey()}` },
      body: form,
      cache: "no-store",
      signal: AbortSignal.timeout(STT_TIMEOUT_MS)
    });
    if (response.status === 429) return { ok: false, reason: "rate_limited" };
    if (!response.ok) return { ok: false, reason: "unavailable" };
    const data = (await response.json()) as { text?: string; segments?: Array<{ text?: string; no_speech_prob?: number; avg_logprob?: number }> };
    return { ok: true, text: cleanTranscript(data.text, data.segments) };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
