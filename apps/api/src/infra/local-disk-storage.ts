import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { StoragePort, StoredObject } from "../domain/ports.js";

export class LocalDiskStorage implements StoragePort {
  private readonly rootDir: string;

  constructor(rootDir = "./storage") {
    this.rootDir = resolve(rootDir);
  }

  private resolveSafePath(key: string): string {
    const normalized = key.replace(/^\/+/, "");
    const target = resolve(join(this.rootDir, normalized));
    if (!target.startsWith(this.rootDir)) {
      throw new Error("Invalid storage key path");
    }
    return target;
  }

  async put(key: string, body: Buffer, _contentType: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
  }

  async get(key: string): Promise<StoredObject | null> {
    const filePath = this.resolveSafePath(key);
    try {
      const [body, info] = await Promise.all([readFile(filePath), stat(filePath)]);
      const ext = key.split(".").pop()?.toLowerCase();
      const contentType =
        ext === "pdf"
          ? "application/pdf"
          : ext === "epub"
            ? "application/epub+zip"
            : ext === "png"
              ? "image/png"
              : ext === "jpg" || ext === "jpeg"
                ? "image/jpeg"
                : "application/octet-stream";
      return { body, contentType, size: info.size };
    } catch {
      return null;
    }
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer | null> {
    const obj = await this.get(key);
    if (!obj) return null;
    return obj.body.subarray(start, end + 1);
  }

  async delete(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await rm(filePath, { force: true });
  }
}
