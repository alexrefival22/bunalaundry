import { mkdtemp, mkdir, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  readUploadFile,
  removeUploadFile,
  resolveUploadDir,
  uploadDir,
  uploadFilePath,
} from "@/lib/upload-paths";

const cleanup: string[] = [];

afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(cleanup.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("resolveUploadDir", () => {
  it("uses public/uploads for a normal local checkout", () => {
    const root = path.join(tmpdir(), "buna-app");
    expect(resolveUploadDir(root)).toBe(path.join(root, "public", "uploads"));
  });

  it("uses a persistent storage directory outside the standalone build", () => {
    const root = path.join(tmpdir(), "buna-app");
    const standalone = path.join(root, ".next", "standalone");
    expect(resolveUploadDir(standalone)).toBe(path.join(root, "storage", "uploads"));
  });

  it("also detects a nested working directory inside the standalone build", () => {
    const root = path.join(tmpdir(), "buna-app");
    const nested = path.join(root, ".next", "standalone", "public", "uploads");
    expect(resolveUploadDir(nested)).toBe(path.join(root, "storage", "uploads"));
  });

  it("honours an absolute UPLOAD_DIR", () => {
    const target = path.join(tmpdir(), "persistent-uploads");
    expect(resolveUploadDir(path.join(tmpdir(), "app"), target)).toBe(path.normalize(target));
  });

  it("resolves a relative UPLOAD_DIR against the working directory", () => {
    const root = path.join(tmpdir(), "buna-app");
    expect(resolveUploadDir(root, "var/uploads")).toBe(path.join(root, "var", "uploads"));
  });

  it("falls back to env-configured uploadDir()", () => {
    const target = path.join(tmpdir(), "env-uploads");
    vi.stubEnv("UPLOAD_DIR", target);
    expect(uploadDir()).toBe(path.normalize(target));
  });
});

describe("uploadFilePath", () => {
  const base = path.join(tmpdir(), "uploads");

  it("resolves a safe file name inside the upload directory", () => {
    expect(uploadFilePath(base, "qris-123-abcd.png")).toBe(path.join(base, "qris-123-abcd.png"));
  });

  it("rejects traversal and absolute paths", () => {
    expect(() => uploadFilePath(base, "../secret.txt")).toThrow();
    expect(() => uploadFilePath(base, "..\\secret.txt")).toThrow();
    expect(() => uploadFilePath(base, path.join(tmpdir(), "outside.png"))).toThrow();
  });
});

describe("readUploadFile / removeUploadFile", () => {
  it("reads and deletes a file from the configured directory", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "buna-uploads-"));
    cleanup.push(dir);
    vi.stubEnv("UPLOAD_DIR", dir);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "qris-test.png"), Buffer.from("png-bytes"));

    const bytes = await readUploadFile("qris-test.png");
    expect(bytes?.toString()).toBe("png-bytes");

    await removeUploadFile("qris-test.png");
    expect(await readUploadFile("qris-test.png")).toBeNull();
  });

  it("returns null for a missing file", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "buna-uploads-"));
    cleanup.push(dir);
    vi.stubEnv("UPLOAD_DIR", dir);
    expect(await readUploadFile("qris-does-not-exist.png")).toBeNull();
  });
});