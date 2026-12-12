import test from "node:test";
import assert from "node:assert/strict";
import { departures } from "../services/ride/src/schedule";
import {
  availableSeats,
  fits,
  parcelFits,
} from "../services/ride/src/capacity";
import { issue, open, valid } from "../services/delivery/src/codes";
import { phone, point } from "../packages/runtime/validation";
import { demoLookup } from "../services/geospatial/src/demo";
const empty = { seats: 0, weight: 0, volume: 0, parcels: 0 };
const capacity = { seats: 4, weight: 5000, volume: 1000, parcels: 2 };
test("demo reverse geocoding never labels a distant GPS position with a sample stop", () => {
  const oldMode = process.env.SEVAK_DEMO_MODE,
    oldProject = process.env.FIREBASE_PROJECT_ID;
  process.env.SEVAK_DEMO_MODE = "true";
  process.env.FIREBASE_PROJECT_ID = "demo-sevak";
  try {
    const raipur = demoLookup("geocode/reverse", {
      lon: "81.6296",
      lat: "21.2514",
    });
    assert.deepEqual(raipur.features, []);
    const nearby = demoLookup("geocode/reverse", {
      lon: "78.342657",
      lat: "29.612674",
    });
    assert.equal(
      (nearby.features[0] as { properties: { formatted: string } }).properties
        .formatted,
      "Najibabad",
    );
    assert.deepEqual(
      nearby.features[0].geometry.coordinates,
      [78.342657, 29.612674],
    );
    const suggestions = demoLookup("geocode/autocomplete", { text: "Jala" });
    assert.deepEqual(
      suggestions.features.map((feature: any) => feature.geometry.coordinates),
      [[78.315411, 29.597133]],
    );
  } finally {
    if (oldMode === undefined) delete process.env.SEVAK_DEMO_MODE;
    else process.env.SEVAK_DEMO_MODE = oldMode;
    if (oldProject === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = oldProject;
  }
});
test("seat counts use the busiest overlapping segment", () => {
  const holds = [
    { ...empty, start: 0, end: 0.5, seats: 3 },
    { ...empty, start: 0.5, end: 0.8, seats: 1 },
  ];
  assert.equal(availableSeats(4, holds, 0, 1), 1);
  assert.equal(availableSeats(4, holds, 0.5, 1), 3);
  assert.equal(availableSeats(4, holds, 0.8, 1), 4);
});
test("weekly and daily departures keep the requested local time", () => {
  const first = new Date("2026-12-31T08:30:00+05:30");
  assert.equal(departures(first, null).length, 1);
  assert.equal(
    departures(first, "DAILY")[6].toISOString(),
    "2027-01-06T03:00:00.000Z",
  );
  assert.equal(
    departures(first, "WEEKLY")[3].toISOString(),
    "2027-01-21T03:00:00.000Z",
  );
});
test("seats become available after an intermediate drop-off", () => {
  const booked = { ...empty, start: 0, end: 0.5, seats: 4 };
  assert.equal(
    fits(capacity, [booked], { ...empty, start: 0.5, end: 1, seats: 4 }),
    true,
  );
  assert.equal(
    fits(capacity, [booked], { ...empty, start: 0.4, end: 1, seats: 1 }),
    false,
  );
});
test("overlap is checked at every segment boundary", () => {
  const bookings = [
    { ...empty, start: 0, end: 0.4, seats: 2 },
    { ...empty, start: 0.4, end: 1, seats: 3 },
  ];
  assert.equal(
    fits(capacity, bookings, { ...empty, start: 0, end: 1, seats: 2 }),
    false,
  );
  assert.equal(
    fits(capacity, bookings, { ...empty, start: 0, end: 1, seats: 1 }),
    true,
  );
});
test("parcel dimensions, weight, volume and count are enforced", () => {
  assert.equal(parcelFits([30, 20, 10], [10, 30, 20]), true);
  assert.equal(parcelFits([31, 20, 10], [10, 30, 20]), false);
  for (const key of ["weight", "volume", "parcels"] as const)
    assert.equal(
      fits(capacity, [], {
        ...empty,
        start: 0,
        end: 1,
        [key]: capacity[key] + 1,
      }),
      false,
    );
  assert.equal(fits(capacity, [], { ...empty, start: 0.8, end: 0.2 }), false);
});
test("codes bind to assignment and verification purpose and encrypt round-trip", () => {
  const key = "test-only-key-with-at-least-32-characters";
  const pickup = issue(key, "assignment-1", "pickup");
  const delivery = issue(key, "assignment-1", "delivery", pickup.code);
  assert.match(pickup.code, /^\d{6}$/);
  assert.notEqual(pickup.code, delivery.code);
  assert.equal(
    open(key, "assignment-1", "pickup", pickup.encrypted),
    pickup.code,
  );
  assert.equal(
    valid(key, "assignment-1", "pickup", pickup.code, pickup.digest),
    true,
  );
  assert.equal(
    valid(key, "assignment-2", "pickup", pickup.code, pickup.digest),
    false,
  );
  assert.equal(
    valid(key, "assignment-1", "delivery", pickup.code, pickup.digest),
    false,
  );
  assert.throws(() => open(key, "assignment-2", "pickup", pickup.encrypted));
  const fresh = issue(key, "assignment-1", "pickup", pickup.code);
  assert.equal(
    valid(key, "assignment-1", "pickup", pickup.code, fresh.digest),
    false,
  );
});
test("Indian phones normalize and invalid coordinates are rejected", () => {
  assert.equal(phone.parse("9000000101"), "+919000000101");
  assert.throws(() => phone.parse("01234"));
  assert.throws(() => point.parse([29, 181]));
});
