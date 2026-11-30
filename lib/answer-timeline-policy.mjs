// Transcript-based answer timeline. It only uses what is actually measurable from
// the saved transcript (message timestamps and text). It does NOT analyse voice
// tone, face, eye contact, confidence or emotion.
export const LONG_PAUSE_SECONDS = 90;
export const VERY_SHORT_WORDS = 8;
export const VERY_LONG_WORDS = 350;
export const FILLER_MIN_COUNT = 4;
export const FILLER_MIN_RATIO = 0.06;

const FILLER_PATTERN = /\b(?:um+|uh+|erm|you know|i mean|basically|literally|kind of|sort of)\b/gi;

export function countWords(text) {
  return typeof text === "string" && text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function countFillers(text) {
  return typeof text === "string" ? (text.match(FILLER_PATTERN) || []).length : 0;
}

export const TIMELINE_FLAG_LABELS = {
  very_short: "Very short answer",
  very_long: "Very long answer",
  long_pause: "Long time before answering",
  filler_heavy: "Many filler words"
};

// messages: chronological [{ id, role, content, createdAt }]
export function buildAnswerTimeline(messages, startedAt) {
  if (!Array.isArray(messages)) return [];
  const startMs = startedAt ? new Date(startedAt).getTime() : NaN;
  const entries = [];
  let lastQuestion = null;
  for (const message of messages) {
    if (!message || typeof message.content !== "string") continue;
    const createdMs = new Date(message.createdAt).getTime();
    if (message.role === "assistant") {
      lastQuestion = { id: message.id, text: message.content, askedMs: createdMs };
      continue;
    }
    if (message.role !== "user" || !lastQuestion) continue;
    const words = countWords(message.content);
    const fillers = countFillers(message.content);
    const responseSeconds = Number.isFinite(createdMs) && Number.isFinite(lastQuestion.askedMs)
      ? Math.max(0, Math.round((createdMs - lastQuestion.askedMs) / 1000))
      : null;
    const flags = [];
    if (words < VERY_SHORT_WORDS) flags.push("very_short");
    if (words > VERY_LONG_WORDS) flags.push("very_long");
    if (responseSeconds !== null && responseSeconds > LONG_PAUSE_SECONDS) flags.push("long_pause");
    if (fillers >= FILLER_MIN_COUNT && words > 0 && fillers / words >= FILLER_MIN_RATIO) flags.push("filler_heavy");
    entries.push({
      questionId: lastQuestion.id ?? null,
      question: lastQuestion.text.slice(0, 500),
      answerPreview: message.content.slice(0, 200),
      offsetSeconds: Number.isFinite(startMs) && Number.isFinite(createdMs) ? Math.max(0, Math.round((createdMs - startMs) / 1000)) : null,
      responseSeconds,
      wordCount: words,
      fillerCount: fillers,
      flags
    });
    lastQuestion = null;
  }
  return entries;
}
