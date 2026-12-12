import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";
import { call, background, type Context } from "../../packages/runtime/auth";
import fixture from "../../infrastructure/demo/market-road.json";
const buyer: Context = {
  ...background("api-gateway"),
  actor: { uid: "demo-buyer", admin: false },
};
const driver: Context = {
  ...background("api-gateway"),
  actor: { uid: "demo-driver", admin: false },
};
const ride = (path: string, body?: unknown) =>
  call("api-gateway", "ride", body ? "POST" : "GET", path, driver, body);
const send = (path: string, body?: unknown, actor = buyer) =>
  call("api-gateway", "delivery", body ? "POST" : "GET", path, actor, body);
const stops = fixture.stops.map(({ name, point }) => ({ name, point }));
async function waitState(id: string, state: string) {
  const end = Date.now() + 35000;
  while (Date.now() < end) {
    const entry = (await send("/parcels")).find((v: any) => v.id === id);
    if (entry?.state === state) return entry;
    await pause(450);
  }
  throw Error("Timed out waiting for " + state);
}
const conflict = (error: any) => error.getStatus?.() === 409;
test("repeat schedules, duplicate publishing, templates, simultaneous selection and pre-pickup rematching", async () => {
  assert.equal(process.env.FIREBASE_PROJECT_ID, "demo-sevak");
  assert.equal(process.env.SEVAK_DEMO_MODE, "true");
  for (const url of [
    process.env.DELIVERY_DATABASE_URL,
    process.env.RIDE_DATABASE_URL,
  ])
    assert(["localhost", "127.0.0.1"].includes(new URL(url!).hostname));
  const road = await call(
    "api-gateway",
    "geospatial",
    "POST",
    "/routes",
    driver,
    { stops },
  );
  const departure = Date.now() + 7200000;
  const trip = {
    vehicleId: "20000000-0000-4000-8000-000000000001",
    routeId: road.id,
    depart: new Date(departure),
    seats: 2,
    weight: 1000,
    volume: 50000,
    parcels: 2,
    fare: 2500,
    parcelFee: 3000,
    maxDetour: 1000,
    recurrence: "WEEKLY",
  };
  const schedule = await ride("/trips", trip);
  assert.equal(schedule.departures.length, 4);
  assert.equal(
    Date.parse(schedule.departures[1].depart),
    departure + 7 * 86400000,
  );
  await assert.rejects(ride("/trips", trip), conflict);
  const current = "/trips/" + schedule.id;
  await ride(current + "/template", { saved: true });
  assert((await ride("/templates")).some((v: any) => v.id === schedule.id));
  await ride(current + "/template", { saved: false });
  await ride(current + "/edit", {
    depart: new Date(departure + 1000),
    fare: 3000,
    parcelFee: 3000,
  });
  const db = new PrismaClient({
    datasourceUrl: process.env.DELIVERY_DATABASE_URL,
  });
  const rides = new PrismaClient({
    datasourceUrl: process.env.RIDE_DATABASE_URL,
  });
  try {
    const held = await call("api-gateway", "ride", "POST", "/bookings", buyer, {
      tripId: schedule.id,
      pickup: stops[0].point,
      drop: stops[2].point,
      seats: 2,
      key: crypto.randomUUID(),
    });
    await assert.rejects(
      ride(current + "/edit", {
        depart: new Date(departure + 2000),
        fare: 4500,
        parcelFee: 3000,
      }),
      conflict,
    );
    await rides.reservation.update({
      where: { id: held.id },
      data: { expires: new Date(Date.now() - 1000) },
    });
    await assert.rejects(
      ride("/bookings/" + held.id + "/action", { action: "confirm" }),
      conflict,
    );
    const ids: string[] = [];
    for (let i = 0; i < 2; i++) {
      const parcel = await send("/parcels", {
        pickup: stops[0],
        destination: stops[2],
        description: "Demo parcel",
        category: "parts",
        weight: 500,
        dimensions: [10, 10, 10],
        ready: new Date(),
        fee: 3000,
        declared: true,
      });
      ids.push(parcel.id);
      const path = "/parcels/" + parcel.id;
      const offer = await send(path + "/offers", {
        tripId: schedule.id,
        fee: 3000,
      });
      const selected = await Promise.allSettled(
        [1, 2].map(() => send(path + "/select", { offerId: offer.id })),
      );
      assert.equal(selected.filter((r) => r.status === "fulfilled").length, 1);
      await send(path + "/action", { action: "accept" }, driver);
      const assigned = await waitState(parcel.id, "ASSIGNED");
      if (!i) {
        const code = await send(path + "/code/pickup", undefined, driver);
        await db.code.updateMany({
          where: { assignmentId: assigned.assignmentId, purpose: "pickup" },
          data: { expires: new Date(Date.now() - 1000) },
        });
        await assert.rejects(
          send(path + "/verify/pickup", { code: code.code }),
          conflict,
        );
        await send(path + "/regenerate/pickup", {}, driver);
      }
    }
    assert.equal(
      await rides.reservation.count({
        where: { tripId: schedule.id, kind: "PARCEL", state: "CONFIRMED" },
      }),
      2,
    );
    const matches = await call(
      "delivery",
      "ride",
      "POST",
      "/internal/search",
      buyer,
      {
        tripId: schedule.id,
        pickup: stops[0].point,
        drop: stops[2].point,
        seats: 0,
        weight: 1,
        volume: 1,
        parcels: 1,
        dimensions: [1, 1, 1],
      },
    );
    assert.equal(matches.length, 0);
    for (const occurrence of schedule.departures)
      await ride("/trips/" + occurrence.id + "/action", {
        state: "CANCELLED",
        progress: 0,
      });
    for (const id of ids) {
      const p = await waitState(id, "MATCHING");
      assert.equal(p.assignmentId, null);
      await assert.rejects(
        send("/parcels/" + id + "/code/pickup", undefined, driver),
        conflict,
      );
      await send("/parcels/" + id + "/action", { action: "cancel" });
    }
  } finally {
    await Promise.all([db.$disconnect(), rides.$disconnect()]);
  }
});
