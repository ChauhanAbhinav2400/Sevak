import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { postgis } from "@electric-sql/pglite-postgis";
import { segmentQuery } from "../../services/geospatial/src/spatial-query";
import names from "../../docs/services.json";
test("all service migrations execute on PostgreSQL with PostGIS", async () => {
  for (const name of names) {
    const db = await PGlite.create({ extensions: { postgis } });
    try {
      if (name === "geospatial") await db.exec("CREATE EXTENSION postgis");
      for (const f of (
        await readdir("services/" + name + "/migrations")
      ).sort())
        await db.exec(
          await readFile("services/" + name + "/migrations/" + f, "utf8"),
        );
      if (name === "geospatial") {
        // Synthetic out-and-back road returning through the same pickup point.
        await db.exec(`
         INSERT INTO "Road"(id,owner,points,geometry,meters,seconds,corridor)
         VALUES ('loop','test','[]','{}',4000,400,100);
         INSERT INTO road_segment(road,leg,seq,geom,a,b,ta,tb) VALUES
           ('loop',0,0,ST_GeomFromText('LINESTRING(78 29,78.01 29)',4326),0,.25,0,100),
           ('loop',1,1,ST_GeomFromText('LINESTRING(78.01 29,78.02 29)',4326),.25,.5,100,200),
           ('loop',2,2,ST_GeomFromText('LINESTRING(78.02 29,78.01 29)',4326),.5,.75,200,300),
           ('loop',3,3,ST_GeomFromText('LINESTRING(78.01 29,78.01 29.01)',4326),.75,1,300,400);
        `);
        const run = async (progress: number) => {
          const q = segmentQuery({
            ids: ["loop"],
            pickup: [78.01, 29],
            drop: [78.01, 29.01],
            progress: { loop: progress },
          });
          return (
            await db.query<{ start: number; end: number }>(q.text, q.values)
          ).rows;
        };
        assert.equal((await run(0))[0].start, 0.25);
        assert.equal((await run(0.5))[0].start, 0.75);
        assert.deepEqual(await run(0.8), []);
      }
      const rows = await db.query<{ table_name: string }>(
        "SELECT table_name FROM information_schema.tables WHERE table_schema='public'",
      );
      assert(
        rows.rows.some((r) => r.table_name === "Outbox"),
        name,
      );
      assert(
        rows.rows.some((r) => r.table_name === "Processed"),
        name,
      );
      if (name === "bazaar")
        assert(rows.rows.some((r) => r.table_name === "Product"));
    } finally {
      await db.close();
    }
  }
});
