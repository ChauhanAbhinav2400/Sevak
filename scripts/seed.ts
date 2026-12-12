import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash, argon2id } from "argon2";
import {
  firebase,
  background,
  call,
  type Context,
} from "../packages/runtime/auth";
import fixture from "../infrastructure/demo/market-road.json";
const project = process.env.FIREBASE_PROJECT_ID,
  host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
const accounts = [
  ["buyer", "Demo Customer", "+919000000101"],
  ["seller", "Demo Shopkeeper", "+919000000102"],
  ["driver", "Demo Transporter", "+919000000103"],
  ["admin", "Demo Administrator", "+919000000104"],
] as const;
const clients: PrismaClient[] = [];
function database(name: string) {
  const url =
    process.env[name.toUpperCase().replaceAll("-", "_") + "_DATABASE_URL"];
  if (
    !url ||
    !["localhost", "127.0.0.1", "postgres"].includes(new URL(url).hostname)
  )
    throw Error("Seed requires an explicitly local service database");
  const db = new PrismaClient({ datasourceUrl: url });
  clients.push(db);
  return db;
}
function context(role: string): Context {
  return {
    ...background("api-gateway"),
    actor: { uid: "demo-" + role, admin: role === "admin" },
  };
}
async function seed() {
  if (
    process.env.SEVAK_DEMO_MODE !== "true" ||
    !project?.startsWith("demo-") ||
    !host ||
    !["localhost", "127.0.0.1", "auth-emulator"].includes(host.split(":")[0])
  )
    throw Error("Use the local demo setup before seeding");
  const identity = database("identity"),
    shops = database("bazaar"),
    geo = database("geospatial"),
    rides = database("ride"),
    trust = database("trust-safety"),
    orders = database("order"),
    delivery = database("delivery");
  for (const [role, name, phone] of accounts) {
    const uid = "demo-" + role;
    const fa = firebase();
    try {
      await fa.getUser(uid);
    } catch (e: any) {
      if (e.code !== "auth/user-not-found") throw e;
      await fa.createUser({ uid, phoneNumber: phone, displayName: name });
    }
    if (role === "admin") await fa.setCustomUserClaims(uid, { admin: true });
    await identity.profile.upsert({
      where: { uid },
      create: { uid, name, phone, language: "hi", village: "Jalalabad" },
      update: {},
    });
    await identity.credential.upsert({
      where: { uid },
      create: { uid, hash: await hash("SevakDemo2026!", { type: argon2id }) },
      update: {},
    });
  }
  const [hub, station, village] = fixture.stops;
  for (const [i, s] of fixture.stops.entries()) {
    const id = "00000000-0000-4000-8000-00000000000" + i;
    await geo.place.upsert({
      where: { id },
      create: {
        id,
        name: s.name,
        hindi: s.hindi,
        kind: i === 0 ? "HUB" : i === 1 ? "LANDMARK" : "VILLAGE",
        point: s.point,
        source: fixture.source,
        aliases: [],
        verified: true,
        verifiedAt: new Date(),
        radiusM: i === 0 ? 10000 : null,
      },
      update: {},
    });
  }
  const catalog = [
    [
      "Demo Kisan Tractor Parts",
      "agricultural",
      "Tractor belts, filters and farm tools.",
    ],
    ["Demo Grain Store", "grocery", "Rice, flour and household groceries."],
    [
      "Demo Electric House",
      "electrical",
      "Switches, cables and lighting supplies.",
    ],
  ];
  for (const [i, [name, category, description]] of catalog.entries()) {
    const id = "10000000-0000-4000-8000-00000000000" + i;
    await shops.shop.upsert({
      where: { id },
      create: {
        id,
        name,
        category,
        description,
        secondary: [],
        owner: "demo-seller",
        hub: hub.name,
        address: hub.name,
        landmark: hub.name,
        point: hub.point,
        phone: accounts[1][2],
        publishContact: false,
        hours: "09:00–18:00",
        images: [],
        status: "VERIFIED",
      },
      update: {},
    });
  }
  const vehicleId = "20000000-0000-4000-8000-000000000001";
  await rides.vehicle.upsert({
    where: { id: vehicleId },
    create: {
      id: vehicleId,
      owner: "demo-driver",
      category: "Demo e-rickshaw",
      registration: "DEMO-01",
      seats: 4,
      parcels: 5,
      weight: 40000,
      volume: 100000,
      dimensions: [90, 70, 60],
      documents: [],
    },
    update: {},
  });
  if (
    !(await trust.decision.findFirst({
      where: { kind: "vehicle", subject: vehicleId },
    }))
  )
    await trust.decision.create({
      data: {
        kind: "vehicle",
        subject: vehicleId,
        actor: "demo-admin",
        state: "VERIFIED",
        reason: "Fictional demo vehicle",
      },
    });
  const stops = [hub, station, village].map(({ name, point }) => ({
    name,
    point,
  }));
  const ctx = context("driver");
  let existing = await rides.trip.findMany({
    where: {
      driver: "demo-driver",
      state: "PUBLISHED",
      depart: { gt: new Date() },
    },
    take: 2,
  });
  for (let n = existing.length; n < 2; n++) {
    const road = await call(
      "api-gateway",
      "geospatial",
      "POST",
      "/routes",
      ctx,
      { stops },
    );
    await call("api-gateway", "ride", "POST", "/trips", ctx, {
      vehicleId,
      routeId: road.id,
      depart: new Date(Date.now() + (n + 2) * 3600000),
      seats: 4,
      parcels: 5,
      weight: 40000,
      volume: 100000,
      fare: 2500,
      parcelFee: 3000,
      maxDetour: 1000,
    });
  }
  existing = await rides.trip.findMany({
    where: {
      driver: "demo-driver",
      state: "PUBLISHED",
      depart: { gt: new Date() },
    },
    orderBy: { depart: "asc" },
    take: 1,
  });
  if (
    existing.length &&
    !(await rides.reservation.findFirst({
      where: { tripId: existing[0].id, actor: "demo-buyer" },
    }))
  )
    await call("api-gateway", "ride", "POST", "/bookings", context("buyer"), {
      tripId: existing[0].id,
      key: crypto.randomUUID(),
      pickup: station.point,
      drop: village.point,
      seats: 1,
    });
  const completedId = "30000000-0000-4000-8000-000000000001";
  const yesterday = new Date(Date.now() - 86400000);
  await orders.purchase.upsert({
    where: { id: completedId },
    update: {},
    create: {
      id: completedId,
      shopId: "10000000-0000-4000-8000-000000000000",
      buyer: "demo-buyer",
      seller: "demo-seller",
      pickup: stops[0],
      destination: stops[2],
      createdAt: yesterday,
      revision: 1,
      acceptedRevision: 1,
      state: "FULFILLED",
      photoIds: [],
      notes: "Fictional completed order",
      prepaid: true,
      acknowledged: true,
      items: {
        create: [
          { description: "Tractor fan belt", quantity: 1, unit: "piece" },
        ],
      },
      quotes: {
        create: [
          {
            revision: 1,
            total: 25000,
            prepaid: true,
            lines: [
              {
                description: "Tractor fan belt",
                quantity: 1,
                unitPrice: 25000,
              },
            ],
            createdAt: yesterday,
          },
        ],
      },
      history: {
        create: [
          "REQUESTED",
          "QUOTED",
          "CONFIRMED",
          "PREPARING",
          "READY_FOR_PICKUP",
          "FULFILLED",
        ].map((next, i, all) => ({
          actor: "demo-fixture",
          reason: "Fictional order history",
          previous: all[i - 1] || "",
          next,
          createdAt: new Date(yesterday.getTime() + i * 60000),
        })),
      },
    },
  });
  if (
    !(await orders.purchase.findFirst({
      where: { buyer: "demo-buyer", state: "REQUESTED" },
    }))
  )
    await call("api-gateway", "order", "POST", "/orders", context("buyer"), {
      shopId: "10000000-0000-4000-8000-000000000000",
      items: [{ description: "Tractor fan belt", quantity: 1, unit: "piece" }],
      destination: stops[2],
      notes: "Fictional demo order",
    });
  if (!(await delivery.parcel.findFirst({ where: { sender: "demo-buyer" } })))
    await call(
      "api-gateway",
      "delivery",
      "POST",
      "/parcels",
      context("buyer"),
      {
        pickup: stops[0],
        destination: stops[2],
        category: "documents",
        description: "Demo sealed documents",
        weight: 200,
        dimensions: [25, 18, 2],
        ready: new Date(),
        fee: 3000,
        declared: true,
      },
    );
  console.log(
    "Demo profiles, shops, verified route, rides, booking, order and parcel are ready.",
  );
}
seed()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => Promise.all(clients.map((db) => db.$disconnect())));
