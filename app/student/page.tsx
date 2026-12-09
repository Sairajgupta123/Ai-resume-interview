"use client";

import { useEffect, useMemo, useState } from "react";
import { api, StudentShell, useStudent } from "./student-shell";
import { ScoreChart, type ScorePoint } from "./score-chart";

type Row = { id: string; role: string; status: string; overallScore: number | null; isPractice: boolean; practiceFocus: string[]; durationSeconds: number; createdAt: string };

const statusText = (row: Row) => row.status === "completed" ? "Finished" : row.status === "in_progress" ? "In progress" : "Not started";

export default function StudentDashboard() {
  const student = useStudent();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [practiceBusy, setPracticeBusy] = useState(false);

  useEffect(() => {
    if (!student) return;
    api<{ interviews: Row[] }>("/api/student/interviews").then(result => {
      if (result.ok) setRows(result.data.interviews);
      else setError(result.data.error || "Could not load your interviews.");
    });
  }, [student]);

  const points: ScorePoint[] = useMemo(() => (rows || [])
    .filter(row => row.status === "completed" && row.overallScore !== null)
    .map(row => ({ id: row.id, score: row.overallScore as number, at: row.createdAt, role: row.role, practice: row.isPractice }))
    .reverse(), [rows]);

  const average = points.length ? Math.round(points.reduce((sum, p) => sum + p.score, 0) / points.length) : null;
  const best = points.length ? Math.max(...points.map(p => p.score)) : null;
  const change = points.length >= 2 ? points[points.length - 1].score - points[0].score : null;
  const hasFinished = points.length > 0;

  const practiceWeak = async () => {
    setError(""); setPracticeBusy(true);
    const result = await api<{ inviteUrl: string }>("/api/student/practice", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (!result.ok) { setError(result.data.error || "Could not start practice."); setPracticeBusy(false); return; }
    window.location.assign(result.data.inviteUrl);
  };

  return <StudentShell student={student} active="dashboard">
    <div className="stu-head">
      <div><h1>{student ? `Hi ${student.name || student.email.split("@")[0]}` : "My interviews"}</h1><p className="stu-muted">Your past interviews and how your scores are changing.</p></div>
      <div className="stu-actions">
        {hasFinished && <button className="stu-btn stu-btn-soft" onClick={practiceWeak} disabled={practiceBusy}>{practiceBusy ? "Starting…" : "Practice weak topic"}</button>}
        <a className="stu-btn" href="/student/new">New interview</a>
      </div>
    </div>
    {error && <div className="stu-error" role="alert">{error}</div>}
    {rows === null && !error && <p className="stu-muted">Loading…</p>}
    {rows && rows.length === 0 && <div className="stu-card stu-empty">
      <h2>Take your first interview</h2>
      <p className="stu-muted">Upload your resume, type the role, and Mzia will interview you. It takes about 15 minutes.</p>
      <a className="stu-btn" href="/student/new">Start Interview</a>
    </div>}
    {rows && rows.length > 0 && <>
      <div className="stu-stats">
        <div className="stu-stat"><small>Interviews finished</small><b>{points.length}</b></div>
        <div className="stu-stat"><small>Average score</small><b>{average ?? "–"}</b></div>
        <div className="stu-stat"><small>Best score</small><b>{best ?? "–"}</b></div>
        <div className="stu-stat"><small>Change since first</small><b>{change === null ? "–" : `${change > 0 ? "+" : ""}${change}`}</b></div>
      </div>
      <div className="stu-card"><h2>Score over time</h2><ScoreChart points={points} /></div>
      <div className="stu-card">
        <h2>Past interviews</h2>
        <div className="stu-list">
          {rows.map(row => <div className="stu-row" key={row.id}>
            <div className="stu-row-main"><b>{row.role}</b>
              <small>{new Date(row.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} · {row.isPractice ? `Practice${row.practiceFocus.length ? `: ${row.practiceFocus.join(", ")}` : ""}` : "Full interview"} · {statusText(row)}</small></div>
            <div className="stu-row-score">{row.overallScore !== null ? <><b>{row.overallScore}</b><small>/100</small></> : <small>–</small>}</div>
            {row.status === "completed" ? <a className="stu-btn stu-btn-small" href={`/student/report/${row.id}`}>View report</a> : <span className="stu-muted stu-small">No report</span>}
          </div>)}
        </div>
      </div>
    </>}
  </StudentShell>;
}
