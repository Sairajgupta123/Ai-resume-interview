import { NextRequest, NextResponse } from "next/server";
import { isEmployerAuthenticated } from "@/lib/auth";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TEXT_CHARS = 20_000;
const privateHeaders = { "Cache-Control": "private, no-store, max-age=0" };

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: privateHeaders });
}

// Extracts plain text from an uploaded resume (PDF, DOCX or TXT). The file is
// processed in memory and never stored; only the extracted text is returned.
export async function POST(request: NextRequest) {
  if (!(await isEmployerAuthenticated())) return fail("Unauthorized.", 401);

  const declared = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > MAX_FILE_BYTES + 64 * 1024) {
    return fail("Resume file is too large. Upload a file under 5 MB.", 413);
  }

  let file: File | null = null;
  try {
    const form = await request.formData();
    const value = form.get("file");
    if (value instanceof File) file = value;
  } catch {
    return fail("Upload the resume as a file.", 400);
  }
  if (!file || file.size === 0) return fail("Choose a resume file to upload.", 400);
  if (file.size > MAX_FILE_BYTES) return fail("Resume file is too large. Upload a file under 5 MB.", 413);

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
      return fail("Unsupported file type. Upload a PDF, DOCX or TXT resume.", 415);
    }
  } catch {
    return fail("Could not read this file. It may be scanned, encrypted or damaged. Paste the resume text instead.", 422);
  }

  text = text.replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text) {
    return fail("No readable text found (scanned PDFs are not supported). Paste the resume text instead.", 422);
  }
  const truncated = text.length > MAX_TEXT_CHARS;
  return NextResponse.json({ text: text.slice(0, MAX_TEXT_CHARS), truncated }, { headers: privateHeaders });
}
