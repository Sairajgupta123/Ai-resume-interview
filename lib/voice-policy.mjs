// Pure helpers for the Mzia voice experience: preparing text for natural speech,
// splitting it into chunks a TTS provider accepts, classifying provider errors and
// rejecting speech-to-text hallucinations on silence.

// Groq's Orpheus TTS accepts at most 200 characters of input per request.
export const MAX_SPEECH_CHARS = 200;

const ABBREVIATIONS = [
  [/\be\.g\.,?/gi, "for example,"],
  [/\bi\.e\.,?/gi, "that is,"],
  [/\bvs\.?(?=\s)/gi, "versus"],
  [/\betc\.?/gi, "and so on"],
  [/\bCI\/CD\b/g, "C I C D"],
  [/\bSQL\b/g, "S Q L"],
  [/\bAPIs?\b/g, match => (match.endsWith("s") ? "A P Is" : "A P I")],
  [/\bUI\b/g, "U I"],
  [/\bUX\b/g, "U X"]
];

// Removes formatting a human interviewer would never say out loud.
export function toSpokenText(value) {
  if (typeof value !== "string") return "";
  let text = value
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_~#>]+/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/\s*[\r\n]+\s*/g, ". ")
    .replace(/\.\s*\./g, ".");
  for (const [pattern, replacement] of ABBREVIATIONS) text = text.replace(pattern, replacement);
  return text.replace(/\s+/g, " ").trim();
}

// Splits at sentence boundaries into chunks of at most maxChars. Sentences are
// merged while they fit, so the voice keeps natural phrasing, and over-long
// sentences are broken at commas or spaces.
export function splitIntoSpeechChunks(value, maxChars = MAX_SPEECH_CHARS) {
  const text = toSpokenText(value);
  if (!text) return [];
  const limit = Math.max(40, Math.min(maxChars, MAX_SPEECH_CHARS));
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g)?.map(part => part.trim()).filter(Boolean) ?? [text];
  const pieces = [];
  for (const sentence of sentences) {
    let rest = sentence;
    while (rest.length > limit) {
      const window = rest.slice(0, limit);
      let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(" – "));
      if (cut < limit * 0.4) cut = window.lastIndexOf(" ");
      if (cut < 1) cut = limit;
      pieces.push(rest.slice(0, cut + (rest[cut] === "," || rest[cut] === ";" ? 1 : 0)).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) pieces.push(rest);
  }
  const chunks = [];
  for (const piece of pieces) {
    const last = chunks[chunks.length - 1];
    if (last && (last + " " + piece).length <= limit && last.length < limit * 0.6) chunks[chunks.length - 1] = `${last} ${piece}`;
    else chunks.push(piece);
  }
  return chunks;
}

export function classifyTtsError(status, bodyText) {
  const body = typeof bodyText === "string" ? bodyText.toLowerCase() : "";
  if (body.includes("terms acceptance") || body.includes("model_terms_required")) return "terms_not_accepted";
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status === 404 || body.includes("model_not_found") || body.includes("does not exist")) return "model_unavailable";
  if (status === 400 && body.includes("voice")) return "invalid_voice";
  return "unavailable";
}

// Whisper is known to invent short phrases from silence or noise.
const HALLUCINATIONS = new Set([
  "thank you", "thank you.", "thanks.", "thanks for watching", "thanks for watching.", "you", "you.", "bye.", "bye", "okay.", "."
]);

export function cleanTranscript(text, segments) {
  let kept = typeof text === "string" ? text.trim() : "";
  if (Array.isArray(segments) && segments.length > 0) {
    const speech = segments.filter(segment => !(segment.no_speech_prob > 0.6 && segment.avg_logprob < -0.8));
    if (speech.length === 0) return "";
    kept = speech.map(segment => String(segment.text || "")).join(" ").replace(/\s+/g, " ").trim();
  }
  if (HALLUCINATIONS.has(kept.toLowerCase())) return "";
  return kept;
}

export const MAX_AUDIO_BYTES = 3 * 1024 * 1024;
export const ALLOWED_AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/m4a", "audio/x-m4a"];

export function isAllowedAudioType(type) {
  if (typeof type !== "string") return false;
  const base = type.split(";", 1)[0].trim().toLowerCase();
  return ALLOWED_AUDIO_TYPES.includes(base);
}

export function audioExtension(type) {
  const base = String(type || "").split(";", 1)[0].trim().toLowerCase();
  if (base.includes("ogg")) return "ogg";
  if (base.includes("mp4") || base.includes("m4a")) return "m4a";
  if (base.includes("mpeg")) return "mp3";
  if (base.includes("wav")) return "wav";
  return "webm";
}

// Picks the most natural-sounding English voice the browser offers, used only when the
// server voice is unavailable. Neural/"Natural" voices (Edge, Chrome on Windows) score
// highest; plain compact voices score lowest.
const PREFERRED_NAMES = [/aria/i, /jenny/i, /michelle/i, /emma/i, /ava\b/i, /sonia/i, /libby/i, /natasha/i, /neerja/i, /heera/i, /samantha/i, /serena/i, /zira/i, /google uk english female/i, /google us english/i];

export function pickBestBrowserVoice(voices) {
  const list = (Array.isArray(voices) ? voices : []).filter(voice => voice && typeof voice.lang === "string" && /^en([-_]|$)/i.test(voice.lang));
  if (list.length === 0) return null;
  const score = voice => {
    const name = String(voice.name || "");
    let points = 0;
    if (/natural/i.test(name)) points += 60;
    if (/neural/i.test(name)) points += 50;
    if (/online/i.test(name)) points += 10;
    if (PREFERRED_NAMES.some(pattern => pattern.test(name))) points += 25;
    if (/male\b/i.test(name) && !/female/i.test(name)) points -= 10;
    if (/en[-_](IN|GB|US)/i.test(voice.lang)) points += 5;
    if (voice.localService === false) points += 3;
    if (/espeak|compact/i.test(name)) points -= 40;
    return points;
  };
  return list.slice().sort((a, b) => score(b) - score(a))[0];
}
