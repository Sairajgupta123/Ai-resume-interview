// Node resolve hook: maps the "@/..." tsconfig alias to the project root and lets
// extensionless imports find .ts files, so route handlers load unchanged.
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function withExtension(file) {
  for (const candidate of [file, `${file}.ts`, `${file}.tsx`, `${file}.mjs`, path.join(file, "index.ts")]) {
    if (path.extname(candidate) && existsSync(candidate)) return candidate;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  // next ships CommonJS subpath entry points without extensions.
  if (/^next\/[a-z-]+$/.test(specifier)) return next(specifier + ".js", context);
  if (specifier.startsWith("@/")) {
    const found = withExtension(path.join(root, specifier.slice(2)));
    if (found) return next(pathToFileURL(found).href, context);
  } else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:") && !path.extname(specifier)) {
    const found = withExtension(path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier));
    if (found) return next(pathToFileURL(found).href, context);
  }
  return next(specifier, context);
}
