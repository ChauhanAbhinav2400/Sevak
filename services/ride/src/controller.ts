import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Param,
  Req,
  Body,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { db, emit, lock, type Tx } from "../../../packages/runtime/db";
import {
  user,
  only,
  internal,
  call,
  type HttpRequest,
  type Context,
} from "../../../packages/runtime/auth";
import {
  text,
  id,
  point,
  place,
  dimensions,
  money,
  expectState,
} from "../../../packages/runtime/validation";
import { departures } from "./schedule";
import { availableSeats, fits, parcelFits, slots } from "./capacity";
const count = z.number().int().min(0).max(100000000);
const capacity = z.object({
  seats: count.max(100),
  weight: count,
  volume: count,
  parcels: count.max(500),
});
const load = capacity.extend({
  pickup: point,
  drop: point,
  dimensions: dimensions.optional(),
  after: z.coerce.date().optional(),
  before: z.coerce.date().optional(),
});
const active = {
  state: { in: ["PENDING", "CONFIRMED", "BOARDED"] },
  OR: [{ expires: null }, { expires: { gt: new Date(0) } }],
};
const activeNow = () => ({
  ...active,
  OR: [{ expires: null }, { expires: { gt: new Date() } }],
});
async function eligible(ctx: Context, vehicleId: string) {
  const d = await call(
    "ride",
    "trust-safety",
    "GET",
    "/internal/vehicle/" + vehicleId,
    ctx,
  );
  return d.state === "VERIFIED";
}
export async function matches(
  ctx: Context,
  v: z.infer<typeof load>,
  tripId?: string,
) {
  const start = v.after ?? new Date(),
    end = v.before ?? new Date(start.getTime() + 24 * 3600000);
  const trips = await db.trip.findMany({
    where: {
      id: tripId,
      state: { in: ["PUBLISHED", "IN_PROGRESS"] },
      depart: { gte: new Date(start.getTime() - 24 * 3600000), lte: end },
    },
    orderBy: { depart: "asc" },
    take: 200,
  });
  if (!trips.length) return [];
  // Batch only trips that can share a match. A moving vehicle may have passed a loop already.
  const groups = new Map<number, typeof trips>();
  for (const trip of trips) {
    const group = groups.get(trip.progress) ?? [];
    group.push(trip);
    groups.set(trip.progress, group);
  }
  const results = [];
  const permissions = new Map<string, boolean>();
  for (const batch of groups.values()) {
    const ids = [...new Set(batch.map((t) => t.routeId))];
    const rows = await call<any[]>(
      "ride",
      "geospatial",
      "POST",
      "/internal/match",
      ctx,
      {
        ids,
        progress: Object.fromEntries(batch.map((r) => [r.routeId, r.progress])),
        pickup: v.pickup,
        drop: v.drop,
      },
    );
    for (const t of batch) {
      const m = rows.find((r) => r.id === t.routeId);
      if (!m) continue;
      const eta = new Date(t.depart.getTime() + m.elapsed * 1000);
      if (m.detour > t.maxDetour || eta < start || eta > end) continue;
      const vehicle = await db.vehicle.findUniqueOrThrow({
        where: { id: t.vehicleId },
      });
      if (
        v.dimensions &&
        !parcelFits(v.dimensions, dimensions.parse(vehicle.dimensions))
      )
        continue;
      if (!permissions.has(t.vehicleId))
        permissions.set(t.vehicleId, await eligible(ctx, t.vehicleId));
      if (!permissions.get(t.vehicleId)) continue;
      const held = await db.reservation.findMany({
        where: { tripId: t.id, ...activeNow() },
      });
      if (fits(t, held, { ...v, start: m.start, end: m.end }))
        results.push({
          trip: { ...t, vehicleCategory: vehicle.category },
          availableSeats: availableSeats(t.seats, held, m.start, m.end),
          start: m.start,
          end: m.end,
          detour: m.detour,
          eta,
        });
    }
  }
  return results.sort(
    (a, b) =>
      a.eta.getTime() - b.eta.getTime() ||
      a.detour - b.detour ||
      a.trip.fare - b.trip.fare,
  );
}
@Nest()
export class Controller {
  private async driverInfo(ctx: Context, trips: { driver: string }[]) {
    const ids = [...new Set(trips.map((t) => t.driver))];
    if (!ids.length)
      return new Map<string, { driverName: string; completedRides: number }>();
    const [names, completed] = await Promise.all([
      call<{ uid: string; name: string }[]>(
        "ride",
        "identity",
        "POST",
        "/internal/drivers",
        ctx,
        ids,
      ),
      db.trip.groupBy({
        by: ["driver"],
        where: { driver: { in: ids }, state: "COMPLETED" },
        _count: { _all: true },
      }),
    ]);
    return new Map(
      names.map((p) => [
        p.uid,
        {
          driverName: p.name,
          completedRides:
            completed.find((c) => c.driver === p.uid)?._count._all ?? 0,
        },
      ]),
    );
  }
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return {
      rides: await db.trip.count(),
      reservations: await db.reservation.count({
        where: { kind: "PASSENGER" },
      }),
      activeDrivers: (
        await db.trip.findMany({
          where: {
            OR: [
              { state: "IN_PROGRESS" },
              { state: "PUBLISHED", depart: { gt: new Date() } },
            ],
          },
          select: { driver: true },
          distinct: ["driver"],
        })
      ).length,
      published: await db.trip.count({
        where: { state: "PUBLISHED", depart: { gt: new Date() } },
      }),
      vehicles: await db.vehicle.count(),
    };
  }

  @Post("vehicles") async vehicle(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    const v = capacity
      .extend({
        category: text,
        registration: text,
        dimensions,
        documents: z.array(id).min(1).max(8),
      })
      .parse(body);
    for (const id of v.documents) {
      const f = await call(
        "ride",
        "trust-safety",
        "GET",
        "/internal/media/" + id,
        req.context,
      );
      only(
        f.owner === user(req).uid &&
          f.purpose === "verification" &&
          f.state === "READY",
      );
    }
    return db.vehicle.create({ data: { ...v, owner: user(req).uid } });
  }
  @Get("vehicles") mine(@Req() req: HttpRequest) {
    return db.vehicle.findMany({ where: { owner: user(req).uid } });
  }
  @Get("internal/vehicles") vehicles(@Req() req: HttpRequest) {
    internal(req, "trust-safety");
    return db.vehicle.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  }
  @Post("trips") async post(@Req() req: HttpRequest, @Body() body: unknown) {
    const a = user(req);
    const v = capacity
      .extend({
        vehicleId: id,
        routeId: id,
        depart: z.coerce.date(),
        fare: money,
        parcelFee: money,
        maxDetour: count,
        recurrence: z.enum(["DAILY", "WEEKLY"]).nullable().default(null),
      })
      .parse(body);
    const vehicle = await db.vehicle.findUniqueOrThrow({
      where: { id: v.vehicleId },
    });
    only(vehicle.owner === a.uid && (await eligible(req.context, vehicle.id)));
    expectState(
      v.depart > new Date() &&
        slots.every((k) => v[k] <= vehicle[k]) &&
        (v.seats > 0 || v.parcels > 0),
    );
    const route = await call(
      "ride",
      "geospatial",
      "GET",
      "/routes/" + v.routeId,
      req.context,
    );
    only(route.owner === a.uid);
    return db.$transaction(async (tx) => {
      await lock(tx, "vehicle:" + vehicle.id);
      const dates = departures(v.depart, v.recurrence);
      const existing = await tx.trip.findFirst({
        where: {
          vehicleId: vehicle.id,
          state: { not: "CANCELLED" },
          depart: { in: dates },
        },
      });
      expectState(!existing, "duplicate_departure");
      const trips = [];
      for (const depart of dates) {
        const t = await tx.trip.create({
          data: {
            ...v,
            depart,
            driver: a.uid,
            stops: place.array().parse(route.points),
          },
        });
        trips.push(t);
        await emit(
          tx,
          "ride.published",
          t.id,
          { tripId: t.id },
          req.context.correlation,
        );
      }
      return {
        ...trips[0],
        departures: trips.map((t) => ({ id: t.id, depart: t.depart })),
      };
    });
  }
  @Post("trips/:id/template") async saveTemplate(
    @Req() req: HttpRequest,
    @Param("id") tripId: string,
    @Body() body: unknown,
  ) {
    const uid = user(req).uid;
    const saved = z.object({ saved: z.boolean() }).parse(body).saved;
    await db.trip.findFirstOrThrow({ where: { id: tripId, driver: uid } });
    if (saved)
      await db.$executeRaw`INSERT INTO "RouteTemplate" ("tripId",driver) VALUES (${tripId},${uid}) ON CONFLICT DO NOTHING`;
    else
      await db.$executeRaw`DELETE FROM "RouteTemplate" WHERE "tripId"=${tripId} AND driver=${uid}`;
    return { saved };
  }
  @Get("templates") async templates(@Req() req: HttpRequest) {
    const uid = user(req).uid;
    const list = await db.$queryRaw<
      { tripId: string }[]
    >`SELECT "tripId" FROM "RouteTemplate" WHERE driver=${uid} ORDER BY "createdAt" DESC LIMIT 100`;
    return db.trip.findMany({
      where: { driver: uid, id: { in: list.map((r) => r.tripId) } },
      orderBy: { depart: "desc" },
    });
  }
  @Post("trips/:id/edit") async edit(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const uid = user(req).uid;
    const changes = z
      .object({ depart: z.coerce.date(), fare: money, parcelFee: money })
      .parse(body);
    expectState(changes.depart > new Date());
    return db.$transaction(async (tx) => {
      await lock(tx, id);
      const trip = await tx.trip.findFirstOrThrow({
        where: { id, driver: uid },
      });
      expectState(trip.state === "PUBLISHED" && trip.depart > new Date());
      expectState(
        !(await tx.reservation.findFirst({
          where: { tripId: id, ...activeNow() },
        })),
        "already_reserved",
      );
      return tx.trip.update({ where: { id }, data: changes });
    });
  }
  @Get("mine") mineTrips(@Req() req: HttpRequest) {
    return db.trip.findMany({
      where: { driver: user(req).uid },
      orderBy: [{ createdAt: "desc" }, { depart: "asc" }],
      take: 100,
    });
  }
  @Get("trips") async trips(@Req() req: HttpRequest) {
    const trips = await db.trip.findMany({
      where: { state: "PUBLISHED", depart: { gt: new Date() } },
      orderBy: { depart: "asc" },
      take: 50,
    });
    const vehicles = await db.vehicle.findMany({
      where: { id: { in: trips.map((t) => t.vehicleId) } },
      select: { id: true, category: true },
    });
    const info = await this.driverInfo(req.context, trips);
    return trips
      .filter((trip) => info.has(trip.driver))
      .map((trip) => ({
        ...trip,
        ...info.get(trip.driver),
        vehicleCategory: vehicles.find((v) => v.id === trip.vehicleId)
          ?.category,
      }));
  }
  @Get("trips/:id") trip(@Param("id") id: string) {
    return db.trip.findUniqueOrThrow({ where: { id } });
  }
  @Get("search") async search(
    @Req() req: HttpRequest,
    @Query() q: Record<string, string>,
  ) {
    const rows = await matches(
      req.context,
      load.parse({
        pickup: [Number(q.px), Number(q.py)],
        drop: [Number(q.dx), Number(q.dy)],
        seats: Number(q.seats || 1),
        weight: 0,
        volume: 0,
        parcels: 0,
        after: q.after,
      }),
    );
    const info = await this.driverInfo(
      req.context,
      rows.map((m) => m.trip),
    );
    return rows
      .filter((m) => info.has(m.trip.driver))
      .map((m) => ({ ...m, trip: { ...m.trip, ...info.get(m.trip.driver) } }));
  }
  @Post("internal/search") async parcelSearch(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "delivery");
    const rows = await matches(
      req.context,
      load.parse(body),
      z.object({ tripId: id.optional() }).parse(body).tripId,
    );
    if (!req.context.actor) return rows;
    const info = await this.driverInfo(
      req.context,
      rows.map((m) => m.trip),
    );
    return rows
      .filter((m) => info.has(m.trip.driver))
      .map((m) => ({ ...m, trip: { ...m.trip, ...info.get(m.trip.driver) } }));
  }
  @Post("bookings") async book(@Req() req: HttpRequest, @Body() body: unknown) {
    const v = z
      .object({
        tripId: id,
        pickup: point,
        drop: point,
        seats: count.min(1),
        key: id,
      })
      .parse(body);
    return this.reserve(req, v.tripId, user(req).uid, v.key, "PASSENGER", {
      ...v,
      parcels: 0,
      weight: 0,
      volume: 0,
    });
  }
  @Post("internal/reserve") async parcel(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "delivery");
    const v = load
      .extend({ tripId: id, key: id, actor: text, driver: text })
      .parse(body);
    const t = await db.trip.findUniqueOrThrow({ where: { id: v.tripId } });
    only(t.driver === v.driver);
    return this.reserve(req, t.id, v.actor, v.key, "PARCEL", v);
  }
  private async reserve(
    req: HttpRequest,
    tripId: string,
    actor: string,
    key: string,
    kind: string,
    v: z.infer<typeof load>,
  ) {
    const previous = await db.reservation.findUnique({
      where: { requestKey: key },
    });
    if (previous) {
      only(
        previous.actor === actor &&
          previous.tripId === tripId &&
          previous.kind === kind,
      );
      expectState(["PENDING", "CONFIRMED"].includes(previous.state));
      return previous;
    }
    const [m] = await matches(req.context, v, tripId);
    expectState(m, "no_compatible_ride");
    return db.$transaction(async (tx) => {
      await lock(tx, tripId);
      const t = await tx.trip.findUniqueOrThrow({ where: { id: tripId } });
      expectState(
        ["PUBLISHED", "IN_PROGRESS"].includes(t.state) &&
          t.depart.getTime() === m.trip.depart.getTime() &&
          t.fare === m.trip.fare &&
          t.parcelFee === m.trip.parcelFee &&
          m.start >= t.progress &&
          t.driver !== actor,
      );
      const replay = await tx.reservation.findUnique({
        where: { requestKey: key },
      });
      if (replay) {
        only(
          replay.tripId === tripId &&
            replay.actor === actor &&
            replay.kind === kind,
        );
        expectState(["PENDING", "CONFIRMED"].includes(replay.state));
        return replay;
      }
      const held = await tx.reservation.findMany({
        where: { tripId, ...activeNow() },
      });
      expectState(
        fits(t, held, { ...v, start: m.start, end: m.end }),
        "capacity_unavailable",
      );
      const r = await tx.reservation.create({
        data: {
          tripId,
          actor,
          kind,
          requestKey: key,
          seats: v.seats,
          weight: v.weight,
          volume: v.volume,
          parcels: v.parcels,
          start: m.start,
          end: m.end,
          state: kind === "PARCEL" ? "CONFIRMED" : "PENDING",
          expires: kind === "PARCEL" ? null : new Date(Date.now() + 15 * 60000),
        },
      });
      await emit(
        tx,
        "ride.reserved",
        r.id,
        { users: [actor, t.driver] },
        req.context.correlation,
      );
      return r;
    });
  }
  @Get("bookings/:id/contact") async contact(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    const uid = user(req).uid;
    const r = await db.reservation.findFirstOrThrow({
      where: { id, kind: "PASSENGER", state: { in: ["CONFIRMED", "BOARDED"] } },
    });
    const t = await db.trip.findUniqueOrThrow({ where: { id: r.tripId } });
    only([r.actor, t.driver].includes(uid));
    return call(
      "ride",
      "identity",
      "GET",
      "/internal/contact/" +
        encodeURIComponent(uid === r.actor ? t.driver : r.actor),
      req.context,
    );
  }
  @Get("bookings") async bookings(@Req() req: HttpRequest) {
    const uid = user(req).uid;
    const trips = await db.trip.findMany({
      where: { driver: uid },
      select: { id: true },
    });
    return db.reservation.findMany({
      where: {
        kind: "PASSENGER",
        OR: [{ actor: uid }, { tripId: { in: trips.map((t) => t.id) } }],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
  @Post("bookings/:id/action") async change(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      action = z
        .object({ action: z.enum(["confirm", "cancel", "board", "complete"]) })
        .parse(body).action;
    return db.$transaction(async (tx) => {
      const ref = await tx.reservation.findUniqueOrThrow({ where: { id } });
      await lock(tx, ref.tripId);
      const r = await tx.reservation.findUniqueOrThrow({ where: { id } });
      const t = await tx.trip.findUniqueOrThrow({ where: { id: r.tripId } });
      only(
        r.kind === "PASSENGER" &&
          (a.uid === t.driver || (action === "cancel" && a.uid === r.actor)),
      );
      const allowed = {
        confirm: ["PENDING"],
        cancel: ["CONFIRMED", "PENDING"],
        board: ["CONFIRMED"],
        complete: ["BOARDED"],
      };
      expectState(
        allowed[action].includes(r.state) &&
          (!r.expires || r.expires > new Date()),
      );
      const state = {
        confirm: "CONFIRMED",
        cancel: "CANCELLED",
        board: "BOARDED",
        complete: "COMPLETED",
      }[action];
      await emit(
        tx,
        "booking." + state.toLowerCase(),
        id,
        { users: [r.actor, t.driver] },
        req.context.correlation,
      );
      return tx.reservation.update({
        where: { id },
        data: { state, expires: null },
      });
    });
  }
  @Get("internal/reservation/:key") async reservationStatus(
    @Req() req: HttpRequest,
    @Param("key") key: string,
  ) {
    internal(req, "delivery");
    return db.reservation.findUnique({ where: { requestKey: key } });
  }
  @Post("internal/pickup") async parcelPickup(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "delivery");
    const { key } = z.object({ key: id }).parse(body);
    const ref = await db.reservation.findUniqueOrThrow({
      where: { requestKey: key },
    });
    return db.$transaction(async (tx) => {
      await lock(tx, ref.tripId);
      const r = await tx.reservation.findUniqueOrThrow({
        where: { id: ref.id },
      });
      const t = await tx.trip.findUniqueOrThrow({ where: { id: r.tripId } });
      expectState(
        r.kind === "PARCEL" &&
          ["CONFIRMED", "BOARDED"].includes(r.state) &&
          ["PUBLISHED", "IN_PROGRESS"].includes(t.state),
      );
      return tx.reservation.update({
        where: { id: r.id },
        data: { state: "BOARDED" },
      });
    });
  }
  @Post("internal/release") async release(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "delivery");
    const { key, completed } = z
      .object({ key: id, completed: z.boolean().default(false) })
      .parse(body);
    const ref = await db.reservation.findUnique({ where: { requestKey: key } });
    if (!ref) return { count: 0 };
    return db.$transaction(async (tx) => {
      await lock(tx, ref.tripId);
      const r = await tx.reservation.findUniqueOrThrow({
        where: { id: ref.id },
      });
      expectState(r.kind === "PARCEL" && (completed || r.state !== "BOARDED"));
      return tx.reservation.updateMany({
        where: { id: r.id, state: { in: ["PENDING", "CONFIRMED", "BOARDED"] } },
        data: { state: completed ? "COMPLETED" : "CANCELLED", expires: null },
      });
    });
  }
  @Post("trips/:id/action") async progress(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = z
        .object({
          state: z.enum(["IN_PROGRESS", "COMPLETED", "CANCELLED"]),
          progress: z.number().min(0).max(1),
        })
        .parse(body);
    return db.$transaction(async (tx) => {
      await lock(tx, id);
      const t = await tx.trip.findUniqueOrThrow({ where: { id } });
      only(t.driver === a.uid);
      expectState(
        v.progress >= t.progress &&
          ["PUBLISHED", "IN_PROGRESS"].includes(t.state),
      );
      if (v.state === "CANCELLED") {
        expectState(t.state === "PUBLISHED");
        expectState(
          (await tx.reservation.count({
            where: { tripId: id, state: "BOARDED" },
          })) === 0,
          "handover_already_started",
        );
        await this.cancel(tx, id, req.context);
      }
      if (v.state === "COMPLETED")
        expectState(t.state === "IN_PROGRESS" && v.progress === 1);
      return tx.trip.update({ where: { id }, data: v });
    });
  }
  private async cancel(tx: Tx, id: string, ctx: Context) {
    const held = await tx.reservation.findMany({
      where: { tripId: id, ...activeNow() },
    });
    await tx.reservation.updateMany({
      where: { tripId: id, ...activeNow() },
      data: { state: "CANCELLED", expires: null },
    });
    await emit(
      tx,
      "ride.cancelled",
      id,
      {
        users: held.map((r) => r.actor),
        keys: held.filter((r) => r.kind === "PARCEL").map((r) => r.requestKey),
      },
      ctx.correlation,
    );
  }
}
