// Pulls plain text out of an uploaded resume (PDF, DOCX or TXT). Processed in memory
// only; the file itself is never stored.
export const RESUME_MAX_FILE_BYTES = 5 * 1024 * 1024;
export const RESUME_MAX_TEXT_CHARS = 20_000;

export type ResumeResult = { ok: true; text: string; truncated: boolean } | { ok: false; error: string; status: number };

export async function extractResumeText(file: File): Promise<ResumeResult> {
  if (file.size === 0) return { ok: false, error: "Choose a resume file to upload.", status: 400 };
  if (file.size > RESUME_MAX_FILE_BYTES) return { ok: false, error: "Resume file is too large. Upload a file under 5 MB.", status: 413 };
  const name = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  let text = "";
  try {
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const result = await extractText(pdf, { mergePages: true });
      text = Array.isArray(result.text) ? result.text.join("\n") : result.text;
    } else if (name.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      text = (await mammoth.extractRawText({ buffer })).value;
    } else if (name.endsWith(".txt") || name.endsWith(".md")) {
      text = buffer.toString("utf8");
    } else {
      return { ok: false, error: "Unsupported file type. Upload a PDF, DOCX or TXT resume.", status: 415 };
    }
  } catch {
    return { ok: false, error: "Could not read this file. It may be scanned, encrypted or damaged. Paste the resume text instead.", status: 422 };
  }
  text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) return { ok: false, error: "No readable text found (scanned PDFs are not supported). Paste the resume text instead.", status: 422 };
  return { ok: true, text: text.slice(0, RESUME_MAX_TEXT_CHARS), truncated: text.length > RESUME_MAX_TEXT_CHARS };
}
