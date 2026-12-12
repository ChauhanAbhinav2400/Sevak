import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import {
  call,
  background,
  firebase,
  type Context,
} from "../../packages/runtime/auth";
import fixture from "../../infrastructure/demo/market-road.json";
const user = (uid: string): Context => ({
  ...background("api-gateway"),
  actor: { uid, admin: false },
});
test("concurrent seat requests, segment reuse, reverse and off-route rejection", async () => {
  assert.equal(process.env.FIREBASE_PROJECT_ID, "demo-sevak");
  const driver = user("demo-driver"),
    buyer = user("demo-buyer");
  const stops = fixture.stops.map(({ name, point }) => ({ name, point }));
  const road = await call(
    "api-gateway",
    "geospatial",
    "POST",
    "/routes",
    driver,
    { stops },
  );
  const trip = await call("api-gateway", "ride", "POST", "/trips", driver, {
    vehicleId: "20000000-0000-4000-8000-000000000001",
    routeId: road.id,
    depart: new Date(Date.now() + 3600000),
    seats: 4,
    weight: 40000,
    volume: 100000,
    parcels: 5,
    fare: 2500,
    parcelFee: 3000,
    maxDetour: 1000,
  });
  const booking = {
    tripId: trip.id,
    pickup: stops[0].point,
    drop: stops[1].point,
    seats: 3,
  };
  const results = await Promise.allSettled(
    [0, 1].map(() =>
      call("api-gateway", "ride", "POST", "/bookings", buyer, {
        ...booking,
        key: crypto.randomUUID(),
      }),
    ),
  );
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const reuse = await call("api-gateway", "ride", "POST", "/bookings", buyer, {
    tripId: trip.id,
    pickup: stops[1].point,
    drop: stops[2].point,
    seats: 4,
    key: crypto.randomUUID(),
  });
  assert.equal(reuse.seats, 4);
  const match = (pickup: number[], drop: number[]) =>
    call<any[]>("ride", "geospatial", "POST", "/internal/match", buyer, {
      ids: [road.id],
      pickup,
      drop,
      progress: {},
    });
  assert.deepEqual(await match(stops[2].point, stops[0].point), []);
  assert.deepEqual(await match([0, 0], stops[2].point), []);
  assert.deepEqual(
    await match([...stops[0].point].reverse(), [...stops[2].point].reverse()),
    [],
  );
  const token = await firebase().createCustomToken("demo-driver");
  assert(token.length > 30);
});
