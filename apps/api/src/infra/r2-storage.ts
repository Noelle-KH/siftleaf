import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { StoragePort, StoredObject } from "../domain/ports.js";

export interface S3SendClient {
  send(command: unknown): Promise<unknown>;
}

export interface CloudflareR2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  client?: S3SendClient;
}

interface GetObjectResponseShape {
  ContentType?: string;
  ContentLength?: number;
  Body?: {
    transformToByteArray(): Promise<Uint8Array>;
  };
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
  return (
    e.name === "NoSuchKey" ||
    e.name === "NotFound" ||
    e.$metadata?.httpStatusCode === 404 ||
    e.$metadata?.httpStatusCode === 416
  );
}

export class CloudflareR2Storage implements StoragePort {
  private readonly bucketName: string;
  private readonly client: S3SendClient;

  constructor(config: CloudflareR2Config) {
    this.bucketName = config.bucketName;
    this.client =
      config.client ??
      new S3Client({
        region: "auto",
        endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
      });
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const res = (await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: key,
        }),
      )) as GetObjectResponseShape;

      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      const body = Buffer.from(bytes);
      return {
        body,
        contentType: res.ContentType ?? "application/octet-stream",
        size: res.ContentLength ?? body.byteLength,
      };
    } catch (err) {
      if (isNotFoundError(err)) return null;
      throw err;
    }
  }

  async getRange(key: string, start: number, end: number): Promise<Buffer | null> {
    try {
      const res = (await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucketName,
          Key: key,
          Range: `bytes=${start}-${end}`,
        }),
      )) as GetObjectResponseShape;

      if (!res.Body) return null;
      const bytes = await res.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err) {
      if (isNotFoundError(err)) return null;
      throw err;
    }
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key,
      }),
    );
  }
}
