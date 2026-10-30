import { readFile, unlink } from "fs/promises";
import path from "node:path";

export const LEGACY_UPLOAD_SUBDIR = path.join("public", "uploads");

function standaloneRoot(cwd: string): string | null {
  const marker = `${path.sep}.next${path.sep}standalone`;
  const index = cwd.indexOf(marker);
  if (index < 0) return null;
  return cwd.slice(0, index) || path.sep;
}

export function resolveUploadDir(cwd: string, configured?: string | null): string {
  const value = configured?.trim();
  if (value) {
    return path.isAbsolute(value) ? path.normalize(value) : path.resolve(cwd, value);
  }
  const resolvedCwd = path.resolve(cwd);
  const root = standaloneRoot(resolvedCwd);
  if (root) {
    return path.resolve(root, "storage", "uploads");
  }
  return path.resolve(resolvedCwd, LEGACY_UPLOAD_SUBDIR);
}

export function uploadDir(): string {
  return resolveUploadDir(process.cwd(), process.env.UPLOAD_DIR);
}

export function legacyUploadDir(): string {
  return path.resolve(process.cwd(), LEGACY_UPLOAD_SUBDIR);
}

export function uploadDirs(): string[] {
  const primary = uploadDir();
  const legacy = legacyUploadDir();
  return primary === legacy ? [primary] : [primary, legacy];
}

export function uploadFilePath(dir: string, name: string): string {
  const base = path.resolve(dir);
  // Reject Windows-style separators explicitly: on Linux a name like
  // "..\\secret.txt" is a legal filename, but the intent is traversal and
  // Windows hosts would resolve it as a parent escape.
  if (name.includes("\\")) {
    throw new Error("Path file upload tidak valid.");
  }
  const resolved = path.resolve(base, name);
  if (resolved === base || !resolved.startsWith(`${base}${path.sep}`)) {
    throw new Error("Path file upload tidak valid.");
  }
  return resolved;
}

export async function readUploadFile(name: string): Promise<Buffer | null> {
  for (const dir of uploadDirs()) {
    try {
      return await readFile(uploadFilePath(dir, name));
    } catch {
      continue;
    }
  }
  return null;
}

export async function removeUploadFile(name: string): Promise<void> {
  for (const dir of uploadDirs()) {
    await unlink(uploadFilePath(dir, name)).catch(() => undefined);
  }
}