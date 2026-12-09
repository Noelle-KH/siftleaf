import type { StoragePort, StoredObject } from "../domain/ports.js";

export class InMemoryStorage implements StoragePort {
  private readonly store = new Map<string, StoredObject>();

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.store.set(key, {
      body: Buffer.from(body),
      contentType,
      size: body.length,
    });
  }

  async get(key: string): Promise<StoredObject | null> {
    return this.store.get(key) ?? null;
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer | null> {
    const obj = this.store.get(key);
    if (!obj) return null;
    return obj.body.subarray(start, end + 1);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  size(): number {
    return this.store.size;
  }
}
