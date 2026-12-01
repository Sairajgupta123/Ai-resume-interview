import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_SPEECH_CHARS, audioExtension, classifyTtsError, cleanTranscript, isAllowedAudioType, splitIntoSpeechChunks, toSpokenText
} from "../lib/voice-policy.mjs";

test("spoken text drops formatting, links and emoji", () => {
  const spoken = toSpokenText("**Great!** See [docs](https://example.com) and https://x.io 🎉\n- build an API, e.g. REST");
  assert.ok(!/[*\[\]()]|https?:|🎉/.test(spoken), spoken);
  assert.match(spoken, /A P I/);
  assert.match(spoken, /for example/);
  assert.equal(toSpokenText(null), "");
});

test("chunks respect the provider limit and keep sentences together", () => {
  const chunks = splitIntoSpeechChunks("Thanks for that. Could you walk me through how you designed the caching layer for the read-heavy endpoints?");
  assert.ok(chunks.every(chunk => chunk.length <= MAX_SPEECH_CHARS));
  assert.equal(chunks.join(" ").replace(/\s+/g, " "), "Thanks for that. Could you walk me through how you designed the caching layer for the read-heavy endpoints?");
});

test("very long sentences are split at commas or spaces without losing words", () => {
  const long = Array.from({ length: 60 }, (_, i) => `word${i}`).join(" ") + "?";
  const chunks = splitIntoSpeechChunks(long);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(chunk => chunk.length <= MAX_SPEECH_CHARS));
  assert.equal(chunks.join(" "), long);
  assert.deepEqual(splitIntoSpeechChunks(""), []);
});

test("provider errors are classified", () => {
  assert.equal(classifyTtsError(400, '{"code":"model_terms_required","message":"requires terms acceptance"}'), "terms_not_accepted");
  assert.equal(classifyTtsError(401, ""), "auth");
  assert.equal(classifyTtsError(429, ""), "rate_limited");
  assert.equal(classifyTtsError(404, "model_not_found"), "model_unavailable");
  assert.equal(classifyTtsError(400, "Unknown voice"), "invalid_voice");
  assert.equal(classifyTtsError(500, ""), "unavailable");
});

test("transcripts drop silence hallucinations and no-speech segments", () => {
  assert.equal(cleanTranscript(" Thank you.", []), "");
  assert.equal(cleanTranscript("Thanks for watching", undefined), "");
  assert.equal(cleanTranscript("ignored", [{ text: " hmm", no_speech_prob: 0.9, avg_logprob: -1.5 }]), "");
  assert.equal(
    cleanTranscript("x", [{ text: " I built an API", no_speech_prob: 0.01, avg_logprob: -0.2 }, { text: " noise", no_speech_prob: 0.95, avg_logprob: -2 }]),
    "I built an API"
  );
  assert.equal(cleanTranscript("I used Redis for caching.", undefined), "I used Redis for caching.");
});

test("only supported audio types are accepted", () => {
  assert.equal(isAllowedAudioType("audio/webm;codecs=opus"), true);
  assert.equal(isAllowedAudioType("audio/mp4"), true);
  assert.equal(isAllowedAudioType("application/x-msdownload"), false);
  assert.equal(isAllowedAudioType(undefined), false);
  assert.equal(audioExtension("audio/ogg;codecs=opus"), "ogg");
  assert.equal(audioExtension("audio/webm"), "webm");
});

test("browser fallback prefers natural English voices and avoids robotic ones", async () => {
  const { pickBestBrowserVoice } = await import("../lib/voice-policy.mjs");
  const voices = [
    { name: "eSpeak English", lang: "en-US", localService: true },
    { name: "Microsoft David - English (United States)", lang: "en-US", localService: true },
    { name: "Microsoft Aria Online (Natural) - English (United States)", lang: "en-US", localService: false },
    { name: "Hindi voice", lang: "hi-IN", localService: true }
  ];
  assert.match(pickBestBrowserVoice(voices).name, /Aria/);
  assert.equal(pickBestBrowserVoice([{ name: "Hindi", lang: "hi-IN" }]), null);
  assert.equal(pickBestBrowserVoice(undefined), null);
});
