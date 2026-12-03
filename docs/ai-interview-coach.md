# AI Interview Coach

This document covers the coaching features added on top of the employer interview flow: what they do, how data is handled and what must be configured to deploy them.

## Features

| Area | Behaviour | Main files |
|---|---|---|
| Interviewer styles | Friendly, Professional, Pressure, Skeptical, Rapid-fire, Unexpected. Each style adds different instructions to the interviewer prompt (text and voice). Chosen by the employer on the invitation form. | `lib/interview-style-policy.mjs` |
| Adaptive difficulty | The last three answers decide whether the next question is easier, steady or harder. | `lib/difficulty-policy.mjs`, `lib/adaptive-interview-policy.mjs` |
| Help me answer | Three progressive hint levels per question (clue, direction, answer structure), at most 8 per interview. Every hint lowers the final score by a fixed amount (1/2/3 points, capped at 15). | `lib/hint-policy.mjs`, `InterviewHint` model |
| Coaching report | Dimension scores (each needs a verbatim quote), answer-by-answer coaching, red flags, resume defense, improvement plan, transcript timeline, hint usage and a written scoring method. | `lib/coach-report-policy.mjs`, `lib/answer-timeline-policy.mjs`, `app/coach-report.tsx` |
| Memory and progress | With the candidate's opt-in, per-topic results are remembered and matched by the invitation email. They personalize later interviews and drive levels and achievements. | `lib/candidate-memory-policy.mjs`, `lib/candidate-memory-service.ts` |
| Practice | The candidate can start a focused practice interview (weakest topic, repeated mistakes, all weak skills, custom skill, or retake). Maximum 3 per day. | `app/api/sessions/[id]/practice/route.ts` |

## Privacy model

- Memory is **opt-in per interview** (`Interview.memoryConsentAt`). Without it nothing is stored beyond the normal interview and nothing is read from earlier interviews.
- Candidates are matched by `Interview.candidateEmail`, which is entered by the employer and **not verified**. A mistyped invitation email could show one person another person's aggregate progress. The progress API therefore returns aggregates only (scores, topic names, levels): no transcripts, answers, resumes, reports or other interview IDs. Verify emails, or move to real candidate accounts, before relying on this.
- `InterviewTopicResult` rows are deleted with their interview (cascade), so the existing privacy deletion workflow also removes remembered results.
- Practice interviews are hidden from the employer interview list, analytics and comparison. They are still stored and counted by the privacy retention statistics.
- Levels and achievements are derived on read from scores. Completion alone never raises a level.

## Scoring method

The overall score is the model's holistic 0-100 assessment of demonstrated job-related competence, judged only from candidate answers. Dimension scores and red flags must cite a verbatim candidate quote, otherwise they are reported as "Insufficient evidence" or dropped. Hints subtract a fixed penalty. The recommendation is derived from the final score and the share of skills with supporting evidence. No facial, voice-tone or emotion analysis is performed; the timeline uses only transcript timing, length and filler words.

## Deployment requirements

- Apply the schema: `prisma db push` (SQLite) or a migration for your production database. New fields: `Interview.interviewStyle`, `isPractice`, `practiceFocus`, `memoryConsentAt`; new models: `InterviewHint`, `InterviewTopicResult`; new indexes on `candidateEmail` and `isPractice`.
- Environment variables (all optional):
  - `LLM_API_URL`: OpenAI-compatible chat completions URL (defaults to xAI).
  - `LLM_REPORT_MAX_TOKENS` (default 6000) and `LLM_TURN_MAX_TOKENS` (default 1800): output budgets. Providers with per-minute token caps count them against the cap.
- The per-interview AI rate limiter is in memory. Use a shared store when running more than one instance.
- Provider rate limits (HTTP 429) are retried once after a short wait; persistent limits surface as a retryable error to the candidate.

## Job-readiness score

`calculateJobReadiness` in `lib/candidate-memory-policy.mjs` gives a 0-100 coaching estimate on the progress panel. It needs at least 2 full (non-practice) consented interviews; before that it shows how many more are needed. Weights: performance 60% (last three full scores, newest weighted most), skill coverage 25% (share of topics at 60+), momentum 15% (change between the last two scores). Bands: Job ready 80+, Almost ready 65+, Building 45+, Early stage below. Confidence is low/medium/high at 2, 3 and 5+ full interviews. It is not a hiring prediction and is not shown to employers.

## Improvement-plan tracking

In the candidate report each improvement-plan item has a checkbox. Ticks are stored per interview in `PlanItemCompletion` (position in the saved report, so the report itself is never rewritten) and survive a refresh. `GET/PUT /api/sessions/[id]/plan` is candidate-session only, validates the item position against the report, and is idempotent. The employer dashboard does not show or use it. Apply the schema (`prisma db push`) to create the new table.

## Route tests

`npm run test:routes` loads the real route handlers (`tests/routes/*.test.mjs`) through a small resolve hook (`tests/helpers/`) that maps the `@/` alias and `.ts` imports, and gives each test file its own throwaway SQLite database. It never uses `DATABASE_URL` from `.env`. `npm test` runs the unit tests and then the route tests.

## Not implemented yet

- Verified candidate identity (accounts), required for trustworthy cross-employer history.
- Job marketplace integration. (The job-readiness score exists as a coaching estimate; see above.)
- Company and round simulator, which would need verified company interview data.
- Route-level tests for the interview, voice and employer routes (the plan, progress and practice routes are covered). Provider-backed behaviour was verified with scripted end-to-end runs against a real provider.

## Mzia interview studio (voice and room)

The candidate interview opens in a full-screen studio with the AI interviewer **Mzia**. The previous chat layout is still available from the **More** menu ("Switch to text view").

- **Voice out:** each question is split into short sentences (a provider limit of 200 characters) and spoken one chunk at a time, prefetching the next while the current one plays. Natural voice comes from the server route `POST /api/sessions/[id]/voice/speak` (Groq Orpheus). If it is unavailable the room falls back to the best English voice the browser offers, and finally to subtitles only.
- **Voice in:** the candidate records an answer, `POST /api/sessions/[id]/voice/transcribe` (Groq Whisper) returns text, and the candidate reviews and edits it before sending. Audio is processed in memory and never stored; silence and noise are filtered so the model cannot invent an answer.
- **Capabilities:** `GET /api/sessions/[id]/voice/capabilities` probes the voice provider (cached) so the room and the pre-interview check know which mode is active.
- **Avatar:** an illustrated portrait with idle, listening, speaking and thinking states. The mouth follows the real loudness of the natural voice (an approximation, not phoneme-accurate lip-sync) and uses a gentle motion with browser voices. To use a licensed photo instead, add `public/avatars/mzia.webp` (or `.jpg`/`.png`); the photo gets the same breathing and state treatment but no lip movement.
- **Subtitles, replay, mute, volume, microphone and text mode** are always available. Animations respect `prefers-reduced-motion`.

### Setup for the natural voice

1. In the Groq console playground, open the model `canopylabs/orpheus-v1-english` once and accept its terms. Until then `speak` returns 503 and the room uses the browser voice. The server logs `voice_tts_unavailable` with the reason.
2. Optional: `VOICE_TTS_VOICE` (default `hannah`; choose another voice from the model's list if you prefer), `VOICE_TTS_MODEL`, `VOICE_STT_MODEL`, `VOICE_PROVIDER=none` to disable server voice.
3. The consent text now says audio goes to speech-to-text and question text to text-to-speech providers; update it if you change providers.

The xAI realtime voice path is unchanged and is used instead of Mzia's voice whenever it is connected.
