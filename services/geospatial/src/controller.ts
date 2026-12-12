import { segmentQuery } from "./spatial-query";
import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Body,
  Req,
  Query,
  Param,
  ServiceUnavailableException,
} from "@nestjs/common";
import { z } from "zod";
import { Redis } from "ioredis";
import { createHash } from "node:crypto";
import { db, json } from "../../../packages/runtime/db";
import {
  admin,
  user,
  internal,
  settings,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import {
  text,
  place,
  point,
  expectState,
} from "../../../packages/runtime/validation";
import { demoLookup } from "./demo";
type Point = [number, number];
const cache = new Redis(settings("REDIS_URL"), { lazyConnect: true });
async function provider(path: string, parameters: Record<string, string>) {
  if (process.env.SEVAK_DEMO_MODE === "true")
    return demoLookup(path, parameters);
  const query = new URLSearchParams(parameters);
  const key =
    "sevak:geo:" +
    createHash("sha256")
      .update(path + query.toString())
      .digest("hex");
  const ttl = Number(process.env.GEO_CACHE_SECONDS || 0);
  if (ttl > 0) {
    const cached = await cache.get(key);
    if (cached) return JSON.parse(cached);
  }
  query.set("apiKey", settings("GEOAPIFY_API_KEY"));
  try {
    const r = await fetch("https://api.geoapify.com/v1/" + path + "?" + query, {
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    if (ttl > 0) await cache.setex(key, ttl, JSON.stringify(data));
    return data;
  } catch {
    throw new ServiceUnavailableException("routing_unavailable");
  }
}
async function routing(points: Point[]) {
  const data = await provider("routing", {
    waypoints: points.map(([x, y]) => y + "," + x).join("|"),
    mode: "drive",
    details: "route_details",
  });
  const f = data.features?.[0];
  if (!f || !["LineString", "MultiLineString"].includes(f.geometry.type))
    throw new ServiceUnavailableException("routing_unavailable");
  return f;
}
type Candidate = {
  id: string;
  start: number;
  end: number;
  elapsed: number;
  fromIndex: number;
  toIndex: number;
};
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return {
      villages: await db.place.count({
        where: { verified: true, kind: "VILLAGE" },
      }),
      locations: await db.place.count(),
      routes: await db.road.count(),
    };
  }

  @Get("places") places(@Query("q") term = "", @Query("kind") kind?: string) {
    return db.place.findMany({
      where: {
        verified: true,
        ...(kind ? { kind } : {}),
        OR: [
          { name: { contains: term.slice(0, 80), mode: "insensitive" } },
          { hindi: { contains: term.slice(0, 80) } },
          { aliases: { has: term.slice(0, 80) } },
        ],
      },
      orderBy: { name: "asc" },
      take: 30,
    });
  }
  @Post("places") async edit(@Req() req: HttpRequest, @Body() body: unknown) {
    admin(req);
    const { id, ...v } = z
      .object({
        id: z.string().uuid().optional(),
        name: text,
        hindi: text,
        aliases: z.array(text).max(20),
        kind: z.enum([
          "COUNTRY",
          "STATE",
          "DISTRICT",
          "HUB",
          "VILLAGE",
          "LANDMARK",
        ]),
        parentId: z.string().uuid().nullable(),
        point: point.optional(),
        source: text,
        providerId: z.string().optional(),
        radiusM: z.number().int().positive().optional(),
        verified: z.boolean(),
      })
      .parse(body);
    return id
      ? db.place.update({
          where: { id },
          data: { ...v, verifiedAt: v.verified ? new Date() : null },
        })
      : db.place.create({
          data: { ...v, verifiedAt: v.verified ? new Date() : null },
        });
  }
  @Get("geocode") async geocode(@Query("q") q: string) {
    const term = z.string().trim().min(3).max(180).parse(q);
    const data = await provider("geocode/search", {
      text: term,
      filter: "countrycode:in",
      limit: "5",
    });
    return data.features.map((f: any) => ({
      name: f.properties.formatted,
      point: f.geometry.coordinates,
      providerId: f.properties.place_id,
    }));
  }
  @Get("autocomplete") async autocomplete(
    @Query("q") q: string,
    @Query("lang") lang?: string,
  ) {
    const term = z.string().trim().min(3).max(100).parse(q);
    const verified = await this.places(term);
    const local = verified
      .filter((p) => Array.isArray(p.point))
      .map((p) => ({
        name: lang === "hi" && p.hindi ? p.hindi : p.name,
        point: p.point,
        providerId: p.providerId,
      }));
    const data = await provider("geocode/autocomplete", {
      text: term,
      filter: "countrycode:in",
      lang: lang === "hi" ? "hi" : "en",
      limit: "6",
    }).catch((e) => {
      if (!local.length) throw e;
      return { features: [] };
    });
    const providerResults = data.features.map((f: any) => ({
      name: f.properties.formatted,
      point: f.geometry.coordinates,
      providerId: f.properties.place_id,
    }));
    const seen = new Set<string>();
    return [...local, ...providerResults]
      .filter((row) => {
        const key = JSON.stringify(row.point);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 8);
  }
  @Get("reverse") async reverse(
    @Query("lon") lon: string,
    @Query("lat") lat: string,
  ) {
    const [x, y] = point.parse([Number(lon), Number(lat)]);
    return (
      await provider("geocode/reverse", { lon: String(x), lat: String(y) })
    ).features.map((f: any) => {
      const p = f.properties;
      const locality = p.city || p.town || p.village || p.municipality;
      return {
        name: locality
          ? [locality, p.state].filter(Boolean).join(", ")
          : p.formatted,
        // Reverse geocoding may snap to a street or building. Keep the exact
        // coordinates requested from the device for routing and distance checks.
        point: [x, y] as Point,
      };
    });
  }
  @Post("routes") async route(@Req() req: HttpRequest, @Body() body: unknown) {
    const a = user(req);
    const v = z
      .object({
        stops: z.array(place).min(2).max(12),
        corridor: z.number().int().min(50).max(5000).default(1000),
      })
      .parse(body);
    const f = await routing(v.stops.map((p) => p.point));
    const legs: Point[][] =
      f.geometry.type === "LineString"
        ? [f.geometry.coordinates]
        : f.geometry.coordinates;
    expectState(legs.length === v.stops.length - 1, "route_legs_unavailable");
    return db.$transaction(async (tx) => {
      const r = await tx.road.create({
        data: {
          owner: a.uid,
          points: v.stops,
          geometry: json(f.geometry),
          meters: f.properties.distance,
          seconds: f.properties.time,
          corridor: v.corridor,
        },
      });
      const timing = legs.map((_, i) => Number(f.properties.legs?.[i]?.time));
      expectState(
        timing.every((n) => Number.isFinite(n) && n >= 0),
        "route_times_unavailable",
      );
      await tx.$executeRaw`
        WITH parts AS (SELECT (ord-1)::int AS leg, ST_SetSRID(ST_GeomFromGeoJSON(elem::text),4326) g FROM jsonb_array_elements(${JSON.stringify(legs.map((coordinates) => ({ type: "LineString", coordinates })))}::jsonb) WITH ORDINALITY arr(elem,ord)),
        edges AS (SELECT leg,(s).path[1] n,(s).geom g FROM parts CROSS JOIN LATERAL ST_DumpSegments(g) s),
        lengths AS (SELECT *,ST_Length(g::geography) m FROM edges WHERE ST_Length(g::geography)>0),
        times AS (SELECT *, m / sum(m) OVER(PARTITION BY leg) * ((${JSON.stringify(timing)}::jsonb)->>leg)::float8 t FROM lengths),
        runs AS (SELECT *,sum(m) OVER(ORDER BY leg,n) finish,sum(m) OVER() total,sum(t) OVER(ORDER BY leg,n) arrival FROM times)
        INSERT INTO road_segment(road,leg,seq,geom,a,b,ta,tb) SELECT ${r.id},leg,n,g,(finish-m)/total,finish/total,arrival-t,arrival FROM runs`;
      return r;
    });
  }
  @Get("routes/:id") async get(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    user(req);
    return db.road.findUniqueOrThrow({ where: { id } });
  }
  @Post("internal/match") async match(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "ride");
    const v = z
      .object({
        pickup: point,
        drop: point,
        ids: z.array(z.string().uuid()).max(200),
        progress: z.record(z.string(), z.number()).default({}),
      })
      .parse(body);
    const rows = await db.$queryRaw<Candidate[]>(segmentQuery(v));
    const shortlist = rows.sort((a, b) => a.elapsed - b.elapsed).slice(0, 12);
    return Promise.all(
      shortlist.map(async (c) => {
        const r = await db.road.findUniqueOrThrow({ where: { id: c.id } });
        const stops = place.array().parse(r.points);
        const waypoints: Point[] = [];
        stops.forEach((s, i) => {
          waypoints.push(s.point);
          if (i === c.fromIndex) waypoints.push(v.pickup);
          if (i === c.toIndex) waypoints.push(v.drop);
        });
        const detour = await routing(
          waypoints.filter(
            (p, i, a) =>
              i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1],
          ),
        );
        return {
          ...c,
          detour: Math.max(0, detour.properties.distance - r.meters),
        };
      }),
    );
  }
}
