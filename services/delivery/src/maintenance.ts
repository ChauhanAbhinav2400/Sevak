import { db, lock, emit } from "../../../packages/runtime/db";
import { background, call } from "../../../packages/runtime/auth";
import { assign, unassign } from "./workflow";
// Cycle through the backlog rather than polling only the oldest page forever.
let lastActive = "",
  lastMatching = "";
export async function maintainDelivery() {
  const pending = await db.assignment.findMany({
    where: {
      state: "RESERVING",
      createdAt: { lt: new Date(Date.now() - 60000) },
    },
    take: 20,
  });
  for (const assignment of pending)
    await assign(assignment.id, crypto.randomUUID());
  const stale = await db.assignment.findMany({
    where: {
      state: "OFFERED",
      createdAt: { lt: new Date(Date.now() - 15 * 60000) },
    },
    take: 30,
  });
  for (const a of stale)
    await db.$transaction(async (tx) => {
      await lock(tx, a.parcelId);
      const p = await tx.parcel.findUniqueOrThrow({
        where: { id: a.parcelId },
      });
      const current = await tx.assignment.findUniqueOrThrow({
        where: { id: a.id },
      });
      if (p.assignmentId === a.id && current.state === "OFFERED")
        await unassign(tx, p, "MATCHING", "expiry", crypto.randomUUID());
    });

  const active = await db.parcel.findMany({
    where: {
      state: "ASSIGNED",
      assignmentId: { not: null },
      id: { gt: lastActive },
    },
    orderBy: { id: "asc" },
    take: 40,
  });
  lastActive = active.length === 40 ? active.at(-1)!.id : "";
  for (const ref of active) {
    const reservation = await call(
      "delivery",
      "ride",
      "GET",
      "/internal/reservation/" + ref.assignmentId,
      background("delivery"),
    );
    if (reservation?.state === "CANCELLED")
      await db.$transaction(async (tx) => {
        await lock(tx, ref.id);
        const p = await tx.parcel.findUniqueOrThrow({ where: { id: ref.id } });
        if (p.state === "ASSIGNED" && p.assignmentId === ref.assignmentId)
          await unassign(
            tx,
            p,
            "MATCHING",
            "reconciliation",
            crypto.randomUUID(),
          );
      });
  }
  // Completed reservations are acknowledged by the durable parcel.release consumer.
  const parcels = await db.parcel.findMany({
    where: {
      state: "MATCHING",
      id: { gt: lastMatching },
      OR: [{ deadline: null }, { deadline: { gt: new Date() } }],
    },
    orderBy: { id: "asc" },
    take: 20,
  });
  lastMatching = parcels.length === 20 ? parcels.at(-1)!.id : "";
  for (const p of parcels) {
    const matches = await call<any[]>(
      "delivery",
      "ride",
      "POST",
      "/internal/search",
      background("delivery"),
      {
        pickup: (p.pickup as any).point,
        drop: (p.destination as any).point,
        seats: 0,
        parcels: 1,
        weight: p.weight,
        volume: p.volume,
        dimensions: p.dimensions,
        after: new Date(Math.max(Date.now(), p.ready.getTime())),
        before: p.deadline ?? undefined,
      },
    );
    for (const m of matches)
      await db.$transaction(async (tx) => {
        const marked = await tx.processed.createMany({
          data: [{ id: "match:" + p.id + ":" + m.trip.id }],
          skipDuplicates: true,
        });
        if (marked.count)
          await emit(
            tx,
            "parcel.match",
            p.id,
            { users: [p.sender, m.trip.driver] },
            crypto.randomUUID(),
          );
      });
  }
}
