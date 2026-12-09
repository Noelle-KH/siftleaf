import { describe, expect, it, vi } from "vitest";
import { CloudflareR2Storage, type S3SendClient } from "./r2-storage.js";

describe("CloudflareR2Storage (StoragePort adapter)", () => {
  it("uploads, fetches full object, fetches byte range, deletes, and handles 404/NoSuchKey cleanly", async () => {
    const store = new Map<string, { body: Buffer; contentType: string }>();

    const fakeClient: S3SendClient = {
      send: vi.fn(async (cmd: unknown) => {
        const c = cmd as {
          constructor: { name: string };
          input: {
            Bucket?: string;
            Key?: string;
            Body?: Buffer;
            ContentType?: string;
            Range?: string;
          };
        };
        const name = c.constructor.name;
        const key = c.input.Key ?? "";

        if (name === "PutObjectCommand") {
          store.set(key, {
            body: Buffer.from(c.input.Body ?? Buffer.alloc(0)),
            contentType: c.input.ContentType ?? "application/octet-stream",
          });
          return {};
        }

        if (name === "GetObjectCommand") {
          const item = store.get(key);
          if (!item) {
            const err = new Error("The specified key does not exist.") as Error & {
              name: string;
              $metadata?: { httpStatusCode?: number };
            };
            err.name = "NoSuchKey";
            err.$metadata = { httpStatusCode: 404 };
            throw err;
          }

          let slice = item.body;
          if (c.input.Range) {
            const match = c.input.Range.match(/^bytes=(\d+)-(\d+)$/);
            if (match) {
              const start = Number(match[1]);
              const end = Number(match[2]);
              slice = item.body.subarray(start, end + 1);
            }
          }

          return {
            ContentType: item.contentType,
            ContentLength: slice.byteLength,
            Body: {
              transformToByteArray: async () => new Uint8Array(slice),
            },
          };
        }

        if (name === "DeleteObjectCommand") {
          store.delete(key);
          return {};
        }

        throw new Error(`Unexpected command: ${name}`);
      }),
    };

    const storage = new CloudflareR2Storage({
      accountId: "acc-123",
      accessKeyId: "key-123",
      secretAccessKey: "secret-123",
      bucketName: "siftleaf-books",
      client: fakeClient,
    });

    const payload = Buffer.from("%PDF-1.7\nHello Siftleaf R2\n%%EOF", "utf8");
    await storage.put("users/u1/books/b1.pdf", payload, "application/pdf");

    const fetched = await storage.get("users/u1/books/b1.pdf");
    expect(fetched).not.toBeNull();
    expect(fetched?.contentType).toBe("application/pdf");
    expect(fetched?.size).toBe(payload.byteLength);
    expect(fetched?.body.equals(payload)).toBe(true);

    const rangeBuf = await storage.getRange("users/u1/books/b1.pdf", 0, 7);
    expect(rangeBuf?.toString("utf8")).toBe("%PDF-1.7");

    await storage.delete("users/u1/books/b1.pdf");
    expect(await storage.get("users/u1/books/b1.pdf")).toBeNull();
    expect(await storage.getRange("users/u1/books/b1.pdf", 0, 5)).toBeNull();
  });

  it("rethrows unexpected S3 errors and returns null when Body is missing", async () => {
    const emptyClient: S3SendClient = {
      send: vi.fn(async () => ({})),
    };
    const emptyStorage = new CloudflareR2Storage({
      accountId: "acc",
      accessKeyId: "k",
      secretAccessKey: "s",
      bucketName: "b",
      client: emptyClient,
    });
    expect(await emptyStorage.get("x")).toBeNull();
    expect(await emptyStorage.getRange("x", 0, 1)).toBeNull();

    const errorClient: S3SendClient = {
      send: vi.fn(async () => {
        throw new Error("AccessDenied");
      }),
    };
    const errStorage = new CloudflareR2Storage({
      accountId: "acc",
      accessKeyId: "k",
      secretAccessKey: "s",
      bucketName: "b",
      client: errorClient,
    });
    await expect(errStorage.get("x")).rejects.toThrow("AccessDenied");
    await expect(errStorage.getRange("x", 0, 1)).rejects.toThrow("AccessDenied");
  });
});
