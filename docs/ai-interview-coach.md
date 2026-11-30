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

## Not implemented yet

- Verified candidate identity (accounts), required for trustworthy cross-employer history.
- Job marketplace integration and the job-readiness score.
- Company and round simulator, which would need verified company interview data.
- Completion tracking for improvement-plan items.
- Route-level automated tests; behaviour was verified with scripted end-to-end runs against a real provider.
