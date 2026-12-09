import { buildApp } from "./app.js";
import { createDatabase } from "./db/client.js";

const port = Number(process.env.PORT ?? 3001);
const databaseUrl = process.env.DATABASE_URL ?? "file:./local.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;

const { db, close } = createDatabase(databaseUrl, authToken);
const app = await buildApp({ db, logger: true });

const shutdown = async () => {
  await app.close();
  close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port, host: "0.0.0.0" });
