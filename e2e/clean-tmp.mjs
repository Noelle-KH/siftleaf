import { rmSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

const apiDir = resolve(process.cwd(), "apps/api");
const targets = [
  resolve(apiDir, "e2e-tmp.db"),
  resolve(apiDir, "e2e-tmp.db-wal"),
  resolve(apiDir, "e2e-tmp.db-shm"),
  resolve(apiDir, "e2e-tmp-storage"),
];

for (const target of targets) {
  try {
    rmSync(target, { recursive: true, force: true });
  } catch {
    // Ignore transient Windows file lock if a previous process is still exiting
  }
}
