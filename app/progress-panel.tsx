"use client";

import { useEffect, useState } from "react";

type Topic = { kind: string; name: string; attempts: number; firstScore: number; latestScore: number; averageScore: number; trend: string; repeatedWeak: boolean };
type Progress = {
  tracking: boolean;
  interviewsCompleted?: number;
  interviews?: Array<{ date: string; role: string; overallScore: number | null; isPractice: boolean; hintsUsed: number }>;
  topics?: Topic[];
  weakTopics?: string[];
  repeatedWeakTopics?: string[];
  level?: { level: number; name: string; focus: string; nextLevel: { level: number; name: string; requirement: string | null } | null };
  achievements?: Array<{ id: string; title: string; earned: boolean; rule: string }>;
  readiness?:
    | { ready: false; message: string }
    | { ready: true; score: number; band: string; confidence: string; fullInterviews: number; components: { performance: number; skillCoverage: number; momentum: number }; focusAreas: string[] };
  practice?: { canStart: boolean; remainingToday: number; hasWeakTopics: boolean; hasRepeatedMistakes: boolean };
};

const TREND_LABEL: Record<string, string> = { improving: "▲ improving", declining: "▼ declining", steady: "● steady", new: "new" };

export function ProgressPanel({ sessionId }: { sessionId: string }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState("");

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    fetch(`/api/sessions/${encodeURIComponent(sessionId)}/progress`, { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not load your progress.");
        if (!cancelled) setProgress(data);
      })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : "Could not load your progress."); });
    return () => { cancelled = true; };
  }, [sessionId]);

  const startPractice = async (mode: string) => {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/practice`, {
        method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, ...(mode === "custom" ? { customSkill: custom } : {}) })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data.inviteUrl !== "string") throw new Error(data.error || "Could not start practice.");
      window.location.assign(data.inviteUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start practice.");
      setBusy(false);
    }
  };

  if (error && !progress) return <div className="report-card coach-card"><h3>Your progress</h3><p className="error-box">{error}</p></div>;
  if (!progress) return null;
  if (!progress.tracking) {
    return <div className="report-card coach-card"><h3>Your progress</h3><p>Progress tracking was off for this interview, so your results are not remembered. You can turn it on at the start of a future interview.</p></div>;
  }
  const topics = progress.topics || [];
  const practice = progress.practice;
  const canPractice = Boolean(practice?.canStart) && (practice?.remainingToday ?? 0) > 0 && !busy;

  return <div className="report-card coach-card progress-panel">
    <h3>Your progress</h3>
    {progress.level && <p className="coach-line"><b>Level {progress.level.level}: {progress.level.name}</b> — {progress.level.focus}.{progress.level.nextLevel ? <> Next: <b>{progress.level.nextLevel.name}</b>. {progress.level.nextLevel.requirement}</> : " You have reached the top level."}</p>}
    <p className="coach-line">{progress.interviewsCompleted} interview{progress.interviewsCompleted === 1 ? "" : "s"} remembered. Levels and achievements are earned from your scores, not just from completing interviews.</p>

    {progress.readiness && <div className="readiness-card">
      <h4>Job readiness</h4>
      {progress.readiness.ready ? <>
        <p className="coach-line"><b>{progress.readiness.score}/100 · {progress.readiness.band}</b> <small>({progress.readiness.confidence} confidence, based on {progress.readiness.fullInterviews} full interviews)</small></p>
        <div className="score-track"><span style={{ width: `${progress.readiness.score}%` }} /></div>
        <small>Performance {progress.readiness.components.performance} · Skill coverage {progress.readiness.components.skillCoverage} · Momentum {progress.readiness.components.momentum}</small>
        {progress.readiness.focusAreas.length > 0 && <p className="coach-line">Focus next on: {progress.readiness.focusAreas.join(", ")}.</p>}
        <small>This is a coaching estimate from your own interview results. It is not a hiring prediction or a guarantee.</small>
      </> : <p className="coach-line">{progress.readiness.message}</p>}
    </div>}

    {progress.interviews && progress.interviews.length > 1 && <div className="progress-history" aria-label="Overall score over time">
      {progress.interviews.map((item, index) => <div className="progress-bar" key={index} title={`${new Date(item.date).toLocaleDateString()} · ${item.role}${item.isPractice ? " · practice" : ""}`}>
        <span style={{ height: `${Math.max(4, item.overallScore ?? 0)}%` }} /><small>{item.overallScore ?? "–"}</small>
      </div>)}
    </div>}

    {topics.length > 0 && <>
      <h4>Topics</h4>
      {topics.map(topic => <div className="dimension-row" key={`${topic.kind}:${topic.name}`}>
        <div className="dimension-head"><span>{topic.name}{topic.repeatedWeak ? " · repeated weak area" : ""}</span><b>{topic.latestScore}/100 <small>{TREND_LABEL[topic.trend] || ""}</small></b></div>
        <div className="score-track"><span style={{ width: `${topic.latestScore}%` }} /></div>
      </div>)}
    </>}

    {progress.achievements && <>
      <h4>Achievements</h4>
      <div className="achievement-grid">
        {progress.achievements.map(item => <div className={item.earned ? "achievement earned" : "achievement"} key={item.id} title={item.rule}>
          <b>{item.earned ? "✓ " : ""}{item.title}</b><small>{item.rule}</small>
        </div>)}
      </div>
    </>}

    <h4>Practice</h4>
    {!practice?.canStart ? <p>Finish this interview to unlock practice sessions.</p> : <>
      <p className="coach-line">{practice.remainingToday} practice session{practice.remainingToday === 1 ? "" : "s"} left today. Practice questions are new, not repeats.</p>
      {error && <p className="error-box">{error}</p>}
      <div className="practice-actions">
        <button className="outline-btn" disabled={!canPractice || !practice.hasWeakTopics} onClick={() => void startPractice("weakest")}>Practice my weakest topic</button>
        <button className="outline-btn" disabled={!canPractice || !practice.hasWeakTopics} onClick={() => void startPractice("mistakes")}>{practice.hasRepeatedMistakes ? "Practice my repeated mistakes" : "Practice my previous mistakes"}</button>
        <button className="outline-btn" disabled={!canPractice || !practice.hasWeakTopics} onClick={() => void startPractice("all_weak")}>Practice all weak skills</button>
        <button className="outline-btn" disabled={!canPractice} onClick={() => void startPractice("retake")}>Retake the interview</button>
      </div>
      <div className="practice-custom">
        <input value={custom} maxLength={80} onChange={e => setCustom(e.target.value)} placeholder="Or type a skill, e.g. SQL indexing" aria-label="Custom skill to practice" />
        <button className="outline-btn" disabled={!canPractice || custom.trim().length < 2} onClick={() => void startPractice("custom")}>Practice this skill</button>
      </div>
      {!practice.hasWeakTopics && <small>No weak topics found yet, so topic-based practice is unavailable. Retake or pick a custom skill.</small>}
    </>}
  </div>;
}
