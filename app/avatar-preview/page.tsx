"use client";
import "../mzia/mzia.css";
import { MziaAvatar } from "../mzia/mzia-avatar";
export default function Preview() {
  return <main style={{ display: "flex", gap: 24, padding: 24, background: "#0f1424", height: "100vh" }}>
    {(["idle", "speaking", "listening", "thinking"] as const).map(s => <div key={s} className="mzia-stage" style={{ flex: 1, height: "100%" }}><MziaAvatar state={s} level={s === "speaking" ? 0.7 : 0} /></div>)}
  </main>;
}
