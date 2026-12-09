import { buildApp } from "./app.js";
import { createDatabase } from "./db/client.js";
import { initSchema } from "./db/migrate.js";
import { GoogleOAuthVerifier } from "./infra/google-oauth.js";

const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL ?? "file:./local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;
const isProduction = process.env.NODE_ENV === "production";
const appOrigin = process.env.APP_ORIGIN ?? "http://localhost:5173";

const { client, db, close } = createDatabase(databaseUrl, authToken);
await initSchema(client);

const oauth = new GoogleOAuthVerifier({
  clientId: process.env.GOOGLE_CLIENT_ID ?? "",
  clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
  redirectUri: process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3001/api/auth/google/callback",
});

const app = await buildApp({ db, oauth, appOrigin, isProduction, logger: true });

const shutdown = async () => {
  await app.close();
  close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port, host: "0.0.0.0" });
