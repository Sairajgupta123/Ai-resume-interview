"use client";

import { useState, type FormEvent } from "react";
import { api } from "../student-shell";

export default function StudentLoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await api(mode === "login" ? "/api/student/auth/login" : "/api/student/auth/signup", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, name })
    });
    if (!result.ok) { setError(result.data.error || "Something went wrong. Try again."); setBusy(false); return; }
    // Only ever go back to another page inside the student area.
    const next = new URLSearchParams(window.location.search).get("next") || "";
    window.location.assign(/^\/student(\/|$)/.test(next) && !next.startsWith("//") ? next : "/student");
  };

  return <main className="stu-auth">
    <div className="stu-auth-card">
      <img className="stu-auth-logo" src="/images/logo-mark.png" alt="MZOBS" />
      <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
      <p className="stu-muted">Practice interviews with Mzia, get a clear report, and watch your scores grow.</p>
      <div className="stu-tabs" role="tablist">
        <button role="tab" aria-selected={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
        <button role="tab" aria-selected={mode === "signup"} onClick={() => { setMode("signup"); setError(""); }}>Sign up</button>
      </div>
      <form onSubmit={submit}>
        {mode === "signup" && <label>Your name<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" maxLength={80} placeholder="Aarav Sharma" /></label>}
        <label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" placeholder="you@college.edu" /></label>
        <label>Password<input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "signup" ? "At least 8 characters" : ""} /></label>
        {error && <div className="stu-error" role="alert">{error}</div>}
        <button className="stu-btn" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
      </form>
    </div>
  </main>;
}
