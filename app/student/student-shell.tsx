"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

export type Student = { id: string; email: string; name: string | null };

export async function api<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  try {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", ...init });
    const data = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the server. Check your internet and try again." } as T & { error?: string } };
  }
}

// Loads the signed-in student, or sends the visitor to the login page and back again.
export function useStudent() {
  const [student, setStudent] = useState<Student | null>(null);
  useEffect(() => {
    let cancelled = false;
    api<{ student: Student }>("/api/student/me").then(result => {
      if (cancelled) return;
      if (result.ok) setStudent(result.data.student);
      else window.location.replace(`/student/login?next=${encodeURIComponent(window.location.pathname)}`);
    });
    return () => { cancelled = true; };
  }, []);
  return student;
}

export function StudentShell({ student, active, children }: { student: Student | null; active?: "dashboard" | "new"; children: ReactNode }) {
  const logout = useCallback(async () => {
    await api("/api/student/auth/logout", { method: "POST" });
    window.location.assign("/student/login");
  }, []);
  return <>
    <header className="stu-top">
      <a className="stu-brand" href="/student"><img src="/images/logo-mark.png" alt="" /><span>MZOBS <b>Interview Coach</b></span></a>
      <nav aria-label="Student">
        <a href="/student" aria-current={active === "dashboard" ? "page" : undefined}>My interviews</a>
        <a href="/student/new" aria-current={active === "new" ? "page" : undefined}>New interview</a>
      </nav>
      <div className="stu-user">{student && <><span>{student.name || student.email}</span><button className="stu-link" onClick={logout}>Log out</button></>}</div>
    </header>
    <main className="stu-main">{children}</main>
  </>;
}
