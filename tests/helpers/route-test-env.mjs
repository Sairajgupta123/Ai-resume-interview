// Gives a route test file its own throwaway SQLite database. Import this BEFORE
// any module that loads lib/db.ts. Never touches the real DATABASE_URL.
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "route-test-"));
process.env.DATABASE_URL = "file:" + path.join(dir, "test.db").split(path.sep).join("/");
process.env.SESSION_SECRET ||= "route-test-secret-route-test-secret";
execSync("npx prisma db push --skip-generate --accept-data-loss", { stdio: "ignore", env: process.env, shell: true });

export const TOKEN = "route-test-token-".padEnd(48, "x");
export const cookieFor = (id, token = TOKEN) => `mzobs_candidate_${createHash("sha256").update(id).digest("hex").slice(0, 24)}=${token}`;
export const tokenHash = token => createHash("sha256").update(token).digest("hex");
export function cleanup() {
  try { rmSync(dir, { recursive: true, force: true }); } catch {}
}
