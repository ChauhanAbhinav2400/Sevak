import { Prisma } from "@prisma/client";
export function segmentQuery(v: {
  pickup: number[];
  drop: number[];
  ids: string[];
  progress: Record<string, number>;
}) {
  const [px, py] = v.pickup,
    [dx, dy] = v.drop;
  return Prisma.sql`
      WITH inputs AS (SELECT ST_SetSRID(ST_MakePoint(${px},${py}),4326) p, ST_SetSRID(ST_MakePoint(${dx},${dy}),4326) d),
      candidates AS (
        SELECT r.id,s.*,i.p,i.d,
          ST_Distance(s.geom::geography,i.p::geography) pd,
          ST_Distance(s.geom::geography,i.d::geography) dd
        FROM inputs i JOIN "Road" r ON r.id IN (SELECT jsonb_array_elements_text(${JSON.stringify(v.ids)}::jsonb))
        JOIN road_segment s ON s.road=r.id AND
          (ST_DWithin(s.geom::geography,i.p::geography,r.corridor) OR ST_DWithin(s.geom::geography,i.d::geography,r.corridor))
      ), ranked AS (
        SELECT *,min(pd) OVER(PARTITION BY id) nearest_p,min(dd) OVER(PARTITION BY id) nearest_d FROM candidates
      ), pairs AS (
        SELECT s.id,s.leg "fromIndex",e.leg "toIndex",
          s.a+(s.b-s.a)*f.x start,e.a+(e.b-e.a)*f.y "end",
          s.ta+(s.tb-s.ta)*f.x elapsed,s.pd+e.dd deviation
        FROM ranked s JOIN ranked e ON s.id=e.id JOIN "Road" r ON r.id=s.id
        CROSS JOIN LATERAL (SELECT ST_LineLocatePoint(s.geom,s.p) x,ST_LineLocatePoint(e.geom,e.d) y) f
        WHERE s.pd<=LEAST(s.nearest_p+1,r.corridor) AND e.dd<=LEAST(e.nearest_d+1,r.corridor)
      )
      SELECT DISTINCT ON (id) id,start,"end",elapsed,"fromIndex","toIndex" FROM pairs
      WHERE start < "end"-0.000001 AND start >= COALESCE(((${JSON.stringify(v.progress)}::jsonb)->>id)::float8,0)
      ORDER BY id,deviation,start,"end"`;
}
