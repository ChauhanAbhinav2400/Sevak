import "dotenv/config";
import pg from "pg";
import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const names = JSON.parse(
  await readFile(new URL("../docs/services.json", import.meta.url)),
);
export async function migrate(name, url) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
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
      const sql = await readFile(new URL(file, dir), "utf8");
      const hash = createHash("sha256").update(sql).digest("hex");
      const saved = await client.query(
        "SELECT digest FROM sevak_migrations WHERE name=$1",
        [file],
      );
      if (saved.rowCount) {
        if (saved.rows[0].digest !== hash)
          throw Error("Applied migration changed: " + file);
        continue;
      }
      await client.query(sql);
      await client.query("INSERT INTO sevak_migrations VALUES ($1,$2)", [
        file,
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
