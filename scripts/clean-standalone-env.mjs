import { existsSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

const distDir = process.env.BUNA_NEXT_DIST_DIR || ".next";
const standalone = path.join(process.cwd(), distDir, "standalone");

if (existsSync(standalone)) {
  for (const name of readdirSync(standalone)) {
    if (!name.startsWith(".env")) continue;
    const target = path.join(standalone, name);
    rmSync(target, { recursive: true, force: true });
    console.log(`Removed ${path.relative(process.cwd(), target)}`);
  }
}
