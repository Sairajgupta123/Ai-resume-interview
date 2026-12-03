import type { ReactNode } from "react";
import { TIMELINE_FLAG_LABELS } from "@/lib/answer-timeline-policy.mjs";
import { PlanTracker } from "./plan-tracker";

type Rec = Record<string, unknown>;
const rec = (value: unknown): Rec | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Rec) : null);
const arr = (value: unknown): Rec[] => (Array.isArray(value) ? value.map(rec).filter((item): item is Rec => item !== null) : []);
const str = (value: unknown): string => (typeof value === "string" ? value : "");
const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

function formatSeconds(value: number | null) {
  if (value === null) return "–";
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

// One improvement-plan item; `control` lets the candidate view add a done checkbox.
export function PlanItem({ item, control }: { item: Rec; control?: ReactNode }) {
  return <div className="coach-item">
    {control}<b>{str(item.topic)}</b> <span className={`status-chip priority-${str(item.priority)}`}>{str(item.priority)} priority</span>
    <p>{str(item.practice)}</p>
    <small>{num(item.estimatedMinutes) !== null ? `About ${num(item.estimatedMinutes)} min · ` : ""}{str(item.reassessment) ? `Re-test: ${str(item.reassessment)}` : ""}</small>
    {Array.isArray(item.relatedQuestions) && item.relatedQuestions.length > 0 && <ul>{item.relatedQuestions.map((q, i) => <li key={i}>{String(q)}</li>)}</ul>}
  </div>;
}

// Renders the coaching sections of a saved report. Older reports (without
// these sections) simply render nothing extra. Pass planSessionId only in the candidate view to let them tick items off.
export function CoachReport({ report, planSessionId }: { report: unknown; planSessionId?: string }) {
  const data = rec(report);
  if (!data) return null;
  const coach = rec(data.coach);
  const scoring = rec(data.scoring);
  const dimensions = arr(coach?.dimensions);
  const coaching = arr(coach?.answerCoaching);
  const redFlags = arr(coach?.redFlags);
  const resumeDefense = arr(coach?.resumeDefense);
  const plan = arr(coach?.improvementPlan);
  const timeline = arr(data.timeline);
  const hintUsage = arr(data.hintUsage);
  const hintPenalty = num(scoring?.hintPenalty) ?? 0;

  return <>
    {scoring && <div className="report-card coach-card">
      <h3>How this score was calculated</h3>
      <p className="coach-line"><b>{num(scoring.aiScore) ?? "–"}</b> assessed from answers{hintPenalty > 0 ? <> − <b>{hintPenalty}</b> for hints used</> : null} = <b>{num(scoring.finalScore) ?? "–"}</b> / 100</p>
      <details><summary>Scoring method</summary><p>{str(scoring.method)}</p></details>
    </div>}

    {dimensions.length > 0 && <div className="report-card coach-card">
      <h3>Performance dimensions</h3>
      {dimensions.map(item => {
        const score = num(item.score);
        return <div className="dimension-row" key={str(item.name)}>
          <div className="dimension-head"><span>{str(item.name)}</span><b>{score === null ? "Insufficient evidence" : `${score}/100`}</b></div>
          {score !== null && <div className="score-track" role="img" aria-label={`${str(item.name)} ${score} out of 100`}><span style={{ width: `${score}%` }} /></div>}
          {score !== null && <small>“{str(item.evidence)}”{str(item.note) ? ` — ${str(item.note)}` : ""}</small>}
        </div>;
      })}
    </div>}

    {coaching.length > 0 && <div className="report-card coach-card">
      <h3>Answer-by-answer coaching</h3>
      {coaching.map((item, index) => <details className="coach-item" key={index}>
        <summary>{str(item.question)}</summary>
        <p><b>What you did well:</b> {str(item.didWell)}</p>
        <p><b>What you missed:</b> {str(item.missed)}</p>
        {str(item.whyItMatters) && <p><b>Why it matters:</b> {str(item.whyItMatters)}</p>}
        {str(item.recommendedStructure) && <p><b>Suggested structure:</b> {str(item.recommendedStructure)}</p>}
        {Array.isArray(item.structureIssues) && item.structureIssues.length > 0 && <p><b>Structure issues:</b> {item.structureIssues.map(String).join(", ")}</p>}
        <p className="improved-answer"><b>Improved answer:</b> {str(item.improvedAnswer)}</p>
      </details>)}
    </div>}

    {redFlags.length > 0 && <div className="report-card coach-card">
      <h3>Answer red flags</h3>
      {redFlags.map((item, index) => <div className="coach-item" key={index}>
        <b>{str(item.type)}</b>
        <p>{str(item.observation)}</p>
        <small>“{str(item.evidence)}”</small>
        {str(item.suggestion) && <p><b>Try instead:</b> {str(item.suggestion)}</p>}
      </div>)}
      <small>These notes describe individual answers, not the candidate.</small>
    </div>}

    {resumeDefense.length > 0 && <div className="report-card coach-card">
      <h3>Resume defense</h3>
      {resumeDefense.map((item, index) => <div className="coach-item" key={index}>
        <b>{str(item.claim)}</b> <span className={`status-chip status-${str(item.status).split(" ")[0].toLowerCase()}`}>{str(item.status)}</span>
        <p>{str(item.note)}</p>
      </div>)}
    </div>}

    {plan.length > 0 && <div className="report-card coach-card">
      <h3>Improvement plan</h3>
      {planSessionId ? <PlanTracker sessionId={planSessionId} plan={plan} /> : plan.map((item, index) => <PlanItem key={index} item={item} />)}
    </div>}

    {timeline.length > 0 && <div className="report-card coach-card">
      <h3>Answer timeline</h3>
      <div className="timeline-table" role="table">
        {timeline.map((item, index) => {
          const flags = Array.isArray(item.flags) ? item.flags.map(String) : [];
          return <div className="timeline-row" role="row" key={index}>
            <span className="timeline-time">{formatSeconds(num(item.offsetSeconds))}</span>
            <span className="timeline-q">{str(item.question)}<small>{num(item.wordCount) ?? 0} words · answered after {formatSeconds(num(item.responseSeconds))}</small></span>
            <span className="timeline-flags">{flags.length === 0 ? <i>No issues</i> : flags.map(flag => <em key={flag}>{(TIMELINE_FLAG_LABELS as Record<string, string>)[flag] ?? flag}</em>)}</span>
          </div>;
        })}
      </div>
      <small>Based on the saved transcript only (timing, length and filler words). No voice, face or emotion analysis is performed.</small>
    </div>}

    {hintUsage.length > 0 && <div className="report-card coach-card">
      <h3>Hints used</h3>
      {hintUsage.map((item, index) => <p key={index}>{str(item.question) || "Question"} — up to level {num(item.highestLevel)} ({num(item.hintsUsed)} hint{num(item.hintsUsed) === 1 ? "" : "s"})</p>)}
    </div>}
  </>;
}
