"use client";

import { useEffect, useState } from "react";
import { PlanItem } from "./coach-report";

type Progress = { done: number[]; completed: number; total: number; percent: number };

// Candidate-only checklist for the improvement plan. Ticks are saved on the server
// so they survive a refresh; a failed save reverts the checkbox and says so.
export function PlanTracker({ sessionId, plan }: { sessionId: string; plan: Array<Record<string, unknown>> }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<number | null>(null);
  const url = `/api/sessions/${encodeURIComponent(sessionId)}/plan`;

  useEffect(() => {
    let cancelled = false;
    fetch(url, { credentials: "same-origin", cache: "no-store" })
      .then(async response => { const data = await response.json().catch(() => ({})); if (response.ok && !cancelled) setProgress(data); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [url]);

  const toggle = async (itemIndex: number, done: boolean) => {
    setSaving(itemIndex); setError("");
    try {
      const response = await fetch(url, {
        method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemIndex, done })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not save.");
      setProgress(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(null);
    }
  };

  const done = new Set(progress?.done ?? []);
  return <>
    {progress && <p className="coach-line">{progress.completed} of {progress.total} plan items done ({progress.percent}%)</p>}
    {error && <p className="error-box">{error}</p>}
    {plan.map((item, index) => <PlanItem key={index} item={item} control={
      <input type="checkbox" className="plan-check" checked={done.has(index)} disabled={!progress || saving === index}
        aria-label={`Mark "${String(item.topic ?? "item")}" as done`} onChange={event => void toggle(index, event.target.checked)} />
    } />)}
  </>;
}
