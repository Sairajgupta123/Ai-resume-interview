"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import type { StudentReport } from "@/lib/student-policy.mjs";
import { api, StudentShell, useStudent } from "../../student-shell";

type Meta = { id: string; role: string; isPractice: boolean; practiceFocus: string | null; createdAt: string; durationSeconds: number };
type Evidence = { title: string; value?: string; note?: string; quote?: string; extra?: { label: string; quote: string }[] };

// Shows the quote inside the full answer it came from, with the quote highlighted.
function QuoteInContext({ quote, report }: { quote: string; report: StudentReport }) {
  const source = report.questions.find(item => item.answer.includes(quote));
  if (!source) return <blockquote className="stu-quote">“{quote}”</blockquote>;
  const at = source.answer.indexOf(quote);
  return <div className="stu-quote-ctx">
    <small>Your answer to: {source.question}</small>
    <p>{source.answer.slice(0, at)}<mark>{quote}</mark>{source.answer.slice(at + quote.length)}</p>
  </div>;
}

function EvidencePanel({ evidence, report, onClose }: { evidence: Evidence; report: StudentReport; onClose: () => void }) {
  const quotes = evidence.extra && evidence.extra.length ? evidence.extra : evidence.quote ? [{ label: "", quote: evidence.quote }] : [];
  return <div className="stu-evidence" role="region" aria-label={`Evidence for ${evidence.title}`}>
    <div className="stu-evidence-head"><b>Why {evidence.title}{evidence.value ? `: ${evidence.value}` : ""}?</b><button className="stu-link" onClick={onClose}>Close</button></div>
    {evidence.note && <p>{evidence.note}</p>}
    {quotes.length === 0 && <p className="stu-muted">There was not enough in your answers to point to exact words for this one.</p>}
    {quotes.map((item, index) => <Fragment key={index}>{item.label && <small className="stu-evidence-label">{item.label}</small>}<QuoteInContext quote={item.quote} report={report} /></Fragment>)}
  </div>;
}

const bandClass = (score: number | null) => score === null ? "" : score >= 70 ? "hi" : score >= 45 ? "mid" : "lo";

export default function StudentReportPage() {
  const student = useStudent();
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<StudentReport | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (!student || !id) return;
    api<{ interview: Meta; report: StudentReport }>(`/api/student/interviews/${encodeURIComponent(id)}`).then(result => {
      if (result.ok) { setMeta(result.data.interview); setReport(result.data.report); }
      else setError(result.data.error || "Could not load this report.");
    });
  }, [student, id]);

  const practice = async (topic?: string) => {
    setError(""); setBusy(topic || "__auto");
    const result = await api<{ inviteUrl: string }>("/api/student/practice", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fromInterviewId: id, ...(topic ? { topic } : {}) })
    });
    if (!result.ok) { setError(result.data.error || "Could not start practice."); setBusy(null); return; }
    window.location.assign(result.data.inviteUrl);
  };

  if (error && !report) return <StudentShell student={student}><div className="stu-error" role="alert">{error}</div><p><a href="/student">Back to my interviews</a></p></StudentShell>;
  if (!report || !meta) return <StudentShell student={student}><p className="stu-muted">Loading your report…</p></StudentShell>;

  const { overall, communication: comm } = report;
  const evidenceTarget = (key: string, evidence: Evidence): ReactNode => open === key
    ? <EvidencePanel evidence={evidence} report={report} onClose={() => setOpen(null)} /> : null;

  // Every score that comes with exact quotes from the student's own answers.
  const supportQuotes = report.scoreEvidence.skills.filter(item => item.evidence && item.evidence !== "Insufficient evidence").slice(0, 4)
    .map(item => ({ label: `${item.skill} (${item.rating})`, quote: item.evidence }));
  const overallEvidence: Evidence = {
    title: "your overall score", value: overall.score === null ? undefined : `${overall.score}/100`,
    note: `${overall.aiScore ?? overall.score} from judging your answers${overall.hintPenalty > 0 ? `, minus ${overall.hintPenalty} for hints you used` : ""}. It is based only on what you said. These are the exact words that most supported it:`,
    extra: supportQuotes
  };
  const scoreButton = (key: string, label: string, score: number | null, evidence: Evidence) =>
    <button className={`stu-score-btn ${bandClass(score)}`} aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
      <small>{label}</small><b>{score === null ? "–" : score}</b><i>See my words</i>
    </button>;

  const dimension = (name: string, d: { score: number | null; evidence: string; note: string } | null): Evidence =>
    ({ title: name, value: d?.score == null ? undefined : `${d.score}/100`, note: d?.note || undefined, quote: d && d.evidence && d.evidence !== "Insufficient evidence" ? d.evidence : undefined });

  const date = new Date(meta.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const { fillers, answerLength } = comm;
  const topFillers = Object.entries(fillers.byWord).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const weakTopicToPractice = report.improvements[0]?.topic;

  return <StudentShell student={student}>
    <div className="stu-crumb"><a href="/student">← My interviews</a></div>
    <div className="stu-head">
      <div><h1>Your interview report</h1><p className="stu-muted">{meta.role} · {date}{meta.isPractice ? " · Practice session" : ""}</p></div>
      <div className="stu-actions">
        <button className="stu-btn" onClick={() => practice()} disabled={busy !== null}>{busy === "__auto" ? "Starting…" : "Practice weak topic"}</button>
      </div>
    </div>
    {error && <div className="stu-error" role="alert">{error}</div>}

    <section className="stu-card stu-hero" aria-label="Overall score">
      <div className={`stu-ring ${bandClass(overall.score)}`}><b>{overall.score ?? "–"}</b><small>/ 100</small></div>
      <div>
        <span className={`stu-pill ${overall.band.key}`}>{overall.band.label}</span>
        <p className="stu-summary">{overall.summary}</p>
        <button className="stu-link" aria-expanded={open === "overall"} onClick={() => setOpen(open === "overall" ? null : "overall")}>Click to see the exact words behind this score</button>
      </div>
    </section>
    {evidenceTarget("overall", overallEvidence)}

    <section className="stu-card" aria-label="Communication">
      <h2>How you communicated</h2>
      <div className="stu-tiles">
        {scoreButton("communication", "Communication", comm.communication?.score ?? null, dimension("Communication", comm.communication))}
        {scoreButton("clarity", comm.clarity && comm.clarity.name === "Answer Structure" ? "Clarity (structure)" : "Clarity", comm.clarity?.score ?? null, dimension("Clarity", comm.clarity))}
        <div className={`stu-tile ${fillers.verdict.level}`}><small>Filler words</small><b>{fillers.total}</b><span>{fillers.per100} per 100 words</span></div>
        <div className={`stu-tile ${answerLength.verdict.level}`}><small>Average answer length</small><b>{answerLength.averageWords}</b><span>words per answer</span></div>
      </div>
      {open === "communication" && evidenceTarget("communication", dimension("Communication", comm.communication))}
      {open === "clarity" && evidenceTarget("clarity", dimension("Clarity", comm.clarity))}
      <ul className="stu-notes">
        <li>{fillers.verdict.text}{topFillers.length > 0 && <> You used: {topFillers.map(([word, count]) => <span className="stu-chip" key={word}>{word} ×{count}</span>)}</>}</li>
        <li>{answerLength.verdict.text}</li>
      </ul>
      <small className="stu-fine">Filler words and length are counted from the text of your answers (including Hinglish words like matlab, toh and actually). They do not measure your voice or confidence.</small>
    </section>

    <div className="stu-two">
      <section className="stu-card good"><h2>Top strengths</h2>{report.strengths.length ? <ol className="stu-points">{report.strengths.map((text, i) => <li key={i}>{text}</li>)}</ol> : <p className="stu-muted">No clear strengths were found yet.</p>}</section>
      <section className="stu-card warn"><h2>Top things to work on</h2>{report.weaknesses.length ? <ol className="stu-points">{report.weaknesses.map((text, i) => <li key={i}>{text}</li>)}</ol> : <p className="stu-muted">Nothing major came up.</p>}</section>
    </div>

    <section className="stu-card" aria-label="Areas of improvement">
      <h2>What to practice</h2>
      {report.improvements.length === 0 && <p className="stu-muted">No practice plan was created for this interview.</p>}
      {report.improvements.map((item, i) => <div className="stu-improve" key={i}>
        <div className="stu-improve-head"><b>{item.topic}</b>{item.priority && <span className={`stu-pill ${item.priority}`}>{item.priority} priority</span>}{item.minutes !== null && <small>about {item.minutes} min</small>}</div>
        <p>{item.practice}</p>
        {item.relatedQuestions.length > 0 && <ul>{item.relatedQuestions.map((q, j) => <li key={j}>{q}</li>)}</ul>}
        {item.reassessment && <small className="stu-muted">How to check yourself: {item.reassessment}</small>}
        <div><button className="stu-btn stu-btn-small stu-btn-soft" onClick={() => practice(item.topic)} disabled={busy !== null}>{busy === item.topic ? "Starting…" : `Practice ${item.topic}`}</button></div>
      </div>)}
    </section>

    <section className="stu-card" aria-label="Question by question">
      <h2>Your answers, question by question</h2>
      {report.questions.length === 0 && <p className="stu-muted">No answers were saved for this interview.</p>}
      {report.questions.map(item => <details className="stu-q" key={item.number} open={item.number === 1}>
        <summary><span className="stu-qnum">{item.number}</span>{item.question}</summary>
        <div className="stu-q-body">
          <div className="stu-block"><h3>What I said</h3><p>{item.answer}</p><small className="stu-muted">{item.words} words{item.fillers > 0 ? ` · ${item.fillers} filler word${item.fillers === 1 ? "" : "s"}` : ""}</small></div>
          {item.hasCoaching ? <>
            <div className="stu-block good"><h3>What was good</h3><p>{item.didWell}</p></div>
            <div className="stu-block warn"><h3>What was missing</h3><p>{item.missed}</p>{item.whyItMatters && <small className="stu-muted">Why it matters: {item.whyItMatters}</small>}</div>
            <div className="stu-block sample"><h3>A better sample answer</h3><p>{item.improvedAnswer}</p>{item.structure && <small className="stu-muted">Structure to use: {item.structure}</small>}</div>
          </> : <p className="stu-muted">Detailed coaching was written for the six most useful questions. This one was not one of them.</p>}
        </div>
      </details>)}
    </section>

    <section className="stu-card" aria-label="Resume check">
      <h2>Resume check</h2>
      <p className="stu-muted">Mzia asked about claims on your resume. Here is how well you explained them.</p>
      {([["explained", "You explained these well", "good"], ["partly", "You explained these partly", "mid"], ["notExplained", "You could not explain these", "warn"], ["notTested", "Not asked this time", "muted"]] as const).map(([key, title, tone]) => {
        const items = report.resumeCheck[key];
        if (items.length === 0) return null;
        return <div className={`stu-resume ${tone}`} key={key}><h3>{title}</h3>
          {items.map((item, i) => <div key={i}><b>{item.claim}</b>{item.note && <p>{item.note}</p>}</div>)}</div>;
      })}
      {Object.values(report.resumeCheck).every(list => list.length === 0) && <p className="stu-muted">No resume claims were checked in this interview.</p>}
    </section>

    <section className="stu-card" aria-label="All scores">
      <h2>How each score was decided</h2>
      <p className="stu-muted">Click a score to see the exact words from your answers that support it.</p>
      <div className="stu-score-list">
        {report.scoreEvidence.dimensions.map(item => <div key={item.name}>
          <button className="stu-score-row" aria-expanded={open === `d:${item.name}`} onClick={() => setOpen(open === `d:${item.name}` ? null : `d:${item.name}`)}>
            <span>{item.name}</span><div className="stu-bar" aria-hidden="true"><i className={bandClass(item.score)} style={{ width: `${item.score ?? 0}%` }} /></div><b>{item.score === null ? "–" : item.score}</b>
          </button>
          {evidenceTarget(`d:${item.name}`, dimension(item.name, item))}
        </div>)}
        {report.scoreEvidence.skills.map(item => <div key={item.skill}>
          <button className="stu-score-row" aria-expanded={open === `s:${item.skill}`} onClick={() => setOpen(open === `s:${item.skill}` ? null : `s:${item.skill}`)}>
            <span>{item.skill}</span><span className="stu-rating">{item.rating}</span><b aria-hidden="true">›</b>
          </button>
          {evidenceTarget(`s:${item.skill}`, { title: item.skill, value: item.rating, quote: item.evidence !== "Insufficient evidence" ? item.evidence : undefined })}
        </div>)}
      </div>
    </section>

    <div className="stu-footer-cta">
      <button className="stu-btn stu-btn-big" onClick={() => practice(weakTopicToPractice)} disabled={busy !== null}>Practice weak topic</button>
      <a className="stu-btn stu-btn-soft stu-btn-big" href="/student/new">Start a new interview</a>
    </div>
  </StudentShell>;
}
