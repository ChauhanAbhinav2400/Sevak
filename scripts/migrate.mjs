import "dotenv/config";
import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const names = JSON.parse(
  await readFile(new URL("../docs/services.json", import.meta.url)),
);
export async function migrate(name, url, sharedDatabase = false) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    if (sharedDatabase && name === "geospatial")
      await client.query("CREATE EXTENSION IF NOT EXISTS postgis");
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(891233)");
    await client.query(
      "CREATE TABLE IF NOT EXISTS sevak_migrations (name text PRIMARY KEY, digest text NOT NULL)",
    );
    const dir = new URL(
      "../services/" + name + "/migrations/",
      import.meta.url,
    );
    for (const file of (await readdir(dir))
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      const original = await readFile(new URL(file, dir), "utf8");
      const hash = createHash("sha256").update(original).digest("hex");
      const migrationName = name + "/" + file;
      const saved = await client.query(
        "SELECT digest FROM sevak_migrations WHERE name=$1",
        [migrationName],
      );
      if (saved.rowCount) {
        if (saved.rows[0].digest !== hash)
          throw Error("Applied migration changed: " + file);
        continue;
      }
      const legacy = await client.query(
        "SELECT digest FROM sevak_migrations WHERE name=$1",
        [file],
      );
      if (legacy.rowCount) {
        if (legacy.rows[0].digest !== hash)
          throw Error("Applied migration changed: " + file);
        await client.query(
          "UPDATE sevak_migrations SET name=$1 WHERE name=$2",
          [migrationName, file],
        );
        continue;
      }
      const sql = sharedDatabase
        ? original
            .replace('CREATE TABLE "Outbox"', 'CREATE TABLE IF NOT EXISTS "Outbox"')
            .replace('CREATE INDEX "Outbox_sent_createdAt_idx"', 'CREATE INDEX IF NOT EXISTS "Outbox_sent_createdAt_idx"')
            .replace('CREATE TABLE "Processed"', 'CREATE TABLE IF NOT EXISTS "Processed"')
        : original;
      await client.query(sql);
      await client.query("INSERT INTO sevak_migrations VALUES ($1,$2)", [
        migrationName,
        hash,
      ]);
    }
    await client.query("COMMIT");
    console.log("Migrated " + name);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    await client.end();
  }
}
if (process.argv[1]?.replaceAll("\\", "/").endsWith("/migrate.mjs")) {
  for (const n of process.env.SERVICE_NAME
    ? [process.env.SERVICE_NAME]
    : names) {
    const url =
      process.env[n.toUpperCase().replaceAll("-", "_") + "_DATABASE_URL"] ||
      process.env.DATABASE_URL;
    if (!url) throw Error("Missing database URL for " + n);
    await migrate(n, url);
  }
}
