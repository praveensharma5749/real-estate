import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const ADMIN_URL = process.env.TEST_ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const TEST_DB = "re_test";

/** Fresh test database from the same migrations and seed the app uses. */
export default async function () {
  const admin = postgres(ADMIN_URL, { onnotice: () => {} });
  await admin.unsafe(`drop database if exists ${TEST_DB} with (force)`);
  await admin.unsafe(`create database ${TEST_DB}`);
  await admin.end();
  const db = postgres(ADMIN_URL.replace(/\/[^/]+$/, `/${TEST_DB}`), { onnotice: () => {} });
  const dir = join(import.meta.dirname, "../../../supabase");
  for (const f of readdirSync(join(dir, "migrations")).sort()) await db.unsafe(readFileSync(join(dir, "migrations", f), "utf8"));
  await db.unsafe(readFileSync(join(dir, "seed.sql"), "utf8"));
  await db.end();
}
