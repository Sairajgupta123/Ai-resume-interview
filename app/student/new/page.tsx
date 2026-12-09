"use client";

import { useRef, useState } from "react";
import { INTERVIEW_STYLES } from "@/lib/interview-style-policy.mjs";
import { api, StudentShell, useStudent } from "../student-shell";

export default function NewInterviewPage() {
  const student = useStudent();
  const fileRef = useRef<HTMLInputElement>(null);
  const [resume, setResume] = useState("");
  const [fileName, setFileName] = useState("");
  const [reading, setReading] = useState(false);
  const [role, setRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [style, setStyle] = useState("professional");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [starting, setStarting] = useState(false);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(""); setNotice(""); setReading(true); setFileName(file.name);
    const form = new FormData();
    form.append("file", file);
    const result = await api<{ text: string; truncated: boolean }>("/api/student/resume", { method: "POST", body: form });
    setReading(false);
    if (!result.ok) { setError(result.data.error || "Could not read that file."); setFileName(""); return; }
    setResume(result.data.text);
    setNotice(result.data.truncated ? "Your resume was long, so only the first part is used." : "Resume read. Check the text below, you can edit it.");
  };

  const start = async () => {
    setError("");
    setStarting(true);
    const result = await api<{ inviteUrl: string }>("/api/student/interviews", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role, resume, jobDescription, interviewStyle: style })
    });
    if (!result.ok) { setError(result.data.error || "Could not start the interview."); setStarting(false); return; }
    window.location.assign(result.data.inviteUrl);
  };

  const ready = role.trim().length >= 2 && resume.trim().length >= 30;
  return <StudentShell student={student} active="new">
    <section className="stu-narrow">
      <h1>Start a practice interview</h1>
      <p className="stu-muted">Mzia will ask questions about your resume and the role, about 15 minutes. Afterwards you get a report with what to improve.</p>

      <div className="stu-card">
        <h2><span className="stu-step">1</span> Your resume</h2>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={e => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" className="stu-drop" onClick={() => fileRef.current?.click()} disabled={reading}>
          <b>{reading ? "Reading your resume…" : fileName ? `Uploaded: ${fileName}` : "Upload your resume"}</b>
          <small>PDF, Word (.docx) or text, up to 5 MB. Click to {fileName ? "replace" : "choose"} the file.</small>
        </button>
        {notice && <p className="stu-ok">{notice}</p>}
        <label className="stu-field">Or paste your resume text
          <textarea rows={resume ? 8 : 4} value={resume} onChange={e => setResume(e.target.value)} maxLength={20000} placeholder="Paste your resume here if you do not have a file." />
        </label>
      </div>

      <div className="stu-card">
        <h2><span className="stu-step">2</span> Job role</h2>
        <label className="stu-field">Which role are you preparing for?
          <input value={role} onChange={e => setRole(e.target.value)} maxLength={160} placeholder="For example: Frontend Developer" />
        </label>
        <details className="stu-more">
          <summary>More options (optional)</summary>
          <label className="stu-field">Job description
            <textarea rows={4} value={jobDescription} onChange={e => setJobDescription(e.target.value)} maxLength={10000} placeholder="Paste a real job posting to get questions closer to it." />
          </label>
          <label className="stu-field">Interviewer style
            <select value={style} onChange={e => setStyle(e.target.value)}>
              {Object.entries(INTERVIEW_STYLES).map(([key, item]) => <option key={key} value={key}>{item.label} — {item.description}</option>)}
            </select>
          </label>
        </details>
      </div>

      {error && <div className="stu-error" role="alert">{error}</div>}
      <button className="stu-btn stu-btn-big" onClick={start} disabled={!ready || starting || reading}>{starting ? "Starting…" : "Start Interview"}</button>
      <p className="stu-fine">Next you will confirm your camera and microphone. Your answers and scores are saved to your account so you can track your progress.</p>
    </section>
  </StudentShell>;
}
