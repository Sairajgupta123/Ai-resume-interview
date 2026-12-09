"use client";

import { useState } from "react";

export type ScorePoint = { id: string; score: number; at: string; role: string; practice: boolean };

const W = 640, H = 240, PAD = { l: 38, r: 22, t: 16, b: 34 };
const LINE = "#2f6aa3";

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

// One series (overall score, 0-100) so there is no legend. Gridlines stay quiet, the line is
// 2px, markers sit in a 2px surface ring, the latest value is labelled directly, and a
// table view gives the same numbers without relying on the picture.
export function ScoreChart({ points }: { points: ScorePoint[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <p className="stu-muted">Your score chart appears after your first finished interview.</p>;

  const innerW = W - PAD.l - PAD.r, innerH = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length === 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (score: number) => PAD.t + (1 - score / 100) * innerH;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.score).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
    setHover(best);
  };
  const active = hover === null ? null : points[hover];

  return <div className="stu-chart">
    <div className="stu-chart-frame">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Overall score over time. Latest ${last.score} out of 100 across ${points.length} interviews.`}
        onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {[0, 25, 50, 75, 100].map(tick => <g key={tick}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(tick)} y2={y(tick)} stroke="#e6e8f0" strokeWidth="1" />
          <text x={PAD.l - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="#667085">{tick}</text>
        </g>)}
        <text x={PAD.l} y={H - 10} fontSize="11" fill="#667085">{dateLabel(points[0].at)}</text>
        {points.length > 1 && <text x={W - PAD.r} y={H - 10} textAnchor="end" fontSize="11" fill="#667085">{dateLabel(last.at)}</text>}
        {points.length > 1 && <path d={path} fill="none" stroke={LINE} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="#98a2b3" strokeWidth="1" strokeDasharray="3 3" />}
        {points.map((p, i) => <circle key={p.id} cx={x(i)} cy={y(p.score)} r={hover === i ? 6 : 4.5} fill={p.practice ? "#fff" : LINE} stroke={p.practice ? LINE : "#fff"} strokeWidth="2" />)}
        {hover === null && <text x={Math.min(x(points.length - 1), W - PAD.r - 8)} y={y(last.score) - 12} textAnchor="middle" fontSize="12" fontWeight="700" fill="#111827">{last.score}</text>}
      </svg>
      {active && hover !== null && <div className="stu-tip" style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(active.score) / H) * 100}%` }}>
        <b>{active.score}/100</b><span>{active.role}</span><small>{dateLabel(active.at)} · {active.practice ? "Practice" : "Full interview"}</small>
      </div>}
    </div>
    <p className="stu-chart-key"><i className="dot full" /> Full interview <i className="dot practice" /> Practice</p>
    <details className="stu-more">
      <summary>View as table</summary>
      <table className="stu-table"><thead><tr><th>Date</th><th>Role</th><th>Type</th><th>Score</th></tr></thead>
        <tbody>{points.map(p => <tr key={p.id}><td>{dateLabel(p.at)}</td><td>{p.role}</td><td>{p.practice ? "Practice" : "Full"}</td><td>{p.score}</td></tr>)}</tbody></table>
    </details>
  </div>;
}
