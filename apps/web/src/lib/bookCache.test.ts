import { describe, expect, it, vi } from "vitest";
import { bookCache, createLruBookCache, InMemoryBookCacheBackend } from "./bookCache";

function makeBuffer(byteLength: number, fill: number): ArrayBuffer {
  const view = new Uint8Array(byteLength);
  view.fill(fill);
  return view.buffer;
}

describe("createLruBookCache", () => {
  it("stores, retrieves copies, and invalidates mismatched fileSizeBytes", async () => {
    let now = 100;
    const cache = createLruBookCache(new InMemoryBookCacheBackend(), 1024, () => ++now);

    expect(await cache.get("b1", 32)).toBeNull();

    const buf = makeBuffer(32, 0xab);
    await cache.put("b1", 32, buf);

    const hit = await cache.get("b1", 32);
    expect(hit).not.toBeNull();
    expect(hit?.byteLength).toBe(32);
    expect(new Uint8Array(hit!)[0]).toBe(0xab);

    // Mismatched fileSizeBytes misses cleanly
    expect(await cache.get("b1", 64)).toBeNull();
  });

  it("evicts least-recently-used entry when exceeding maxBytes", async () => {
    let now = 0;
    const cache = createLruBookCache(new InMemoryBookCacheBackend(), 100, () => ++now);

    await cache.put("b1", 40, makeBuffer(40, 1)); // t=1
    await cache.put("b2", 40, makeBuffer(40, 2)); // t=2

    // Touch b1 so b2 becomes least-recently-used
    expect(await cache.get("b1", 40)).not.toBeNull(); // t=3

    // Adding b3 (40B -> total 120B > 100B) should evict b2
    await cache.put("b3", 40, makeBuffer(40, 3)); // t=4

    expect(await cache.get("b2", 40)).toBeNull();
    expect(await cache.get("b1", 40)).not.toBeNull();
    expect(await cache.get("b3", 40)).not.toBeNull();
  });

  it("skips oversized entries without evicting existing cache and deletes by bookId", async () => {
    let now = 0;
    const cache = createLruBookCache(new InMemoryBookCacheBackend(), 100, () => ++now);

    await cache.put("b1", 40, makeBuffer(40, 1));
    await cache.put("huge", 150, makeBuffer(150, 9));

    expect(await cache.get("huge", 150)).toBeNull();
    expect(await cache.get("b1", 40)).not.toBeNull();

    await cache.deleteByBookId("b1");
    expect(await cache.get("b1", 40)).toBeNull();
  });

  it("falls back safely when indexedDB is unavailable on the default bookCache singleton", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await bookCache.get("b1", 10)).toBeNull();
    await expect(bookCache.put("b1", 10, makeBuffer(10, 1))).resolves.toBeUndefined();
    await expect(bookCache.deleteByBookId("b1")).resolves.toBeUndefined();
    vi.unstubAllGlobals();
  });
});
