import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";

export type AppDatabase = LibSQLDatabase;

export interface DatabaseConnection {
  client: Client;
  db: AppDatabase;
  close: () => void;
}

export function createDatabase(url: string, authToken?: string): DatabaseConnection {
  const client = createClient({
    url,
    ...(authToken ? { authToken } : {}),
  });
  const db = drizzle(client);
  return {
    client,
    db,
    close: () => client.close(),
  };
}
