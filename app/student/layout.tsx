import "./student.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "My interviews | MZOBS" };

export default function StudentLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="stu">{children}</div>;
}
