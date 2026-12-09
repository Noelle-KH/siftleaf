import { buildApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { initSchema } from "./db/migrate.js";
import type {
  AiProviderPort,
  OAuthProfile,
  OAuthVerifierPort,
  StoragePort,
} from "./domain/ports.js";
import { RealByokAiProvider } from "./infra/byok-ai-provider.js";
import { FakeAiProvider } from "./infra/fake-ai-provider.js";
import { GoogleOAuthVerifier } from "./infra/google-oauth.js";
import { LocalDiskStorage } from "./infra/local-disk-storage.js";
import { CloudflareR2Storage } from "./infra/r2-storage.js";

const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL ?? "file:./local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;
const isProduction = process.env.NODE_ENV === "production";
const appOrigin = (process.env.APP_ORIGIN ?? "http://localhost:5173").replace(/\/+$/, "");

if (isProduction) {
  const key = process.env.MASTER_ENCRYPTION_KEY ?? "";
  if (key.length !== 64 || /^0+$/.test(key)) {
    throw new Error(
      "MASTER_ENCRYPTION_KEY must be a non-zero 64-character hex string in production.",
    );
  }
}

class LocalDevOAuthVerifier implements OAuthVerifierPort {
  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string {
    const callbackUrl = new URL("/api/auth/google/callback", appOrigin);
    callbackUrl.searchParams.set("code", "local-dev-code");
    callbackUrl.searchParams.set("state", params.state);
    return callbackUrl.toString();
  }

  async exchangeCode(_params: { code: string; codeVerifier: string }): Promise<OAuthProfile> {
    return {
      googleSub: "local-dev-user-sub",
      email: "dev@siftleaf.local",
      name: "Local Reader",
      avatarUrl: null,
    };
  }
}

const { client, db, close } = createDatabase(databaseUrl, authToken);
await initSchema(client);

const hasGoogleCreds = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const oauth: OAuthVerifierPort = hasGoogleCreds
  ? new GoogleOAuthVerifier({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      redirectUri:
        process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3001/api/auth/google/callback",
    })
  : new LocalDevOAuthVerifier();

const hasR2Creds = Boolean(
  process.env.R2_ACCOUNT_ID &&
  process.env.R2_ACCESS_KEY_ID &&
  process.env.R2_SECRET_ACCESS_KEY &&
  process.env.R2_BUCKET_NAME,
);
const useR2 = process.env.STORAGE_DRIVER === "r2" || (isProduction && hasR2Creds);
const storage: StoragePort =
  useR2 && hasR2Creds
    ? new CloudflareR2Storage({
        accountId: process.env.R2_ACCOUNT_ID!,
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
        bucketName: process.env.R2_BUCKET_NAME!,
      })
    : new LocalDiskStorage(process.env.LOCAL_STORAGE_DIR ?? "./storage");

const useRealAi =
  process.env.AI_PROVIDER_MODE === "real" ||
  (isProduction && process.env.AI_PROVIDER_MODE !== "fake");
const aiProvider: AiProviderPort = useRealAi ? new RealByokAiProvider() : new FakeAiProvider();

const app = await buildApp({
  db,
  oauth,
  storage,
  aiProvider,
  appOrigin,
  isProduction,
  logger: true,
});

const shutdown = async () => {
  await app.close();
  close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port, host: "0.0.0.0" });
