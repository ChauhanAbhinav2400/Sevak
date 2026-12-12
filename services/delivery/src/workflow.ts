import { db, lock, emit, type Tx } from "../../../packages/runtime/db";
import { background, call, settings } from "../../../packages/runtime/auth";
import { expectState } from "../../../packages/runtime/validation";
import { issue } from "./codes";
export function setState(
  tx: Tx,
  p: { id: string; state: string },
  next: string,
  actor: string,
  reason = "",
) {
  return tx.parcelChange.create({
    data: { parcelId: p.id, previous: p.state, next, actor, reason },
  });
}
export async function unassign(
  tx: Tx,
  p: { id: string; state: string; assignmentId: string | null },
  next: string,
  actor: string,
  correlation: string,
) {
  if (p.assignmentId) {
    const id = p.assignmentId;
    await call(
      "delivery",
      "ride",
      "POST",
      "/internal/release",
      background("delivery"),
      { key: id },
    );
    const old = await tx.assignment.update({
      where: { id },
      data: { state: "CANCELLED" },
    });
    const parcel = await tx.parcel.findUniqueOrThrow({ where: { id: p.id } });
    await emit(
      tx,
      next === "MATCHING" ? "parcel.rematching" : "parcel.cancelled",
      p.id,
      { users: [parcel.sender, parcel.receiver, parcel.handover, old.driver] },
      correlation,
    );
    await tx.code.deleteMany({ where: { assignmentId: id } });
  }
  await setState(tx, p, next, actor);
  return tx.parcel.update({
    where: { id: p.id },
    data: { state: next, assignmentId: null },
  });
}
export async function assign(id: string, correlation: string) {
  await db.$transaction(
    async (tx) => {
      const ref = await tx.assignment.findUniqueOrThrow({ where: { id } });
      await lock(tx, ref.parcelId);
      const p = await tx.parcel.findUniqueOrThrow({
        where: { id: ref.parcelId },
      });
      if (p.state !== "ASSIGNMENT_PENDING" || p.assignmentId !== id) return;
      const ctx = { ...background("delivery"), correlation };
      let reservation;
      try {
        reservation = await call(
          "delivery",
          "ride",
          "POST",
          "/internal/reserve",
          ctx,
          {
            tripId: ref.tripId,
            key: id,
            actor: p.sender,
            driver: ref.driver,
            pickup: (p.pickup as any).point,
            drop: (p.destination as any).point,
            seats: 0,
            weight: p.weight,
            volume: p.volume,
            parcels: 1,
            dimensions: p.dimensions,
            after: new Date(Math.max(Date.now(), p.ready.getTime())),
            before: p.deadline ?? undefined,
          },
        );
      } catch (e: any) {
        if ([403, 404, 409].includes(e.getStatus?.())) {
          await unassign(tx, p, "MATCHING", "ride", correlation);
          return;
        }
        throw e;
      }
      const pickup = issue(settings("CODE_SECRET"), id, "pickup"),
        delivery = issue(settings("CODE_SECRET"), id, "delivery", pickup.code);
      for (const [purpose, c] of [
        ["pickup", pickup],
        ["delivery", delivery],
      ] as const) {
        await tx.code.create({
          data: {
            assignmentId: id,
            purpose,
            digest: c.digest,
            encrypted: c.encrypted,
            expires: new Date(Date.now() + 24 * 3600000),
          },
        });
      }
      await tx.assignment.update({
        where: { id },
        data: { state: "ASSIGNED", reservationId: reservation.id },
      });
      await setState(tx, p, "ASSIGNED", "ride");
      await tx.parcel.update({
        where: { id: p.id },
        data: { state: "ASSIGNED" },
      });
      await emit(
        tx,
        "parcel.assigned",
        p.id,
        { users: [p.sender, p.handover, p.receiver, ref.driver] },
        correlation,
      );
    },
    { timeout: 25000 },
  );
}
export async function cancelOrder(
  tx: Tx,
  orderId: string,
  actor: string,
  correlation: string,
) {
  await lock(tx, "order:" + orderId);
  const ref = await tx.parcel.findUnique({ where: { orderId } });
  if (ref) {
    await lock(tx, ref.id);
    const p = await tx.parcel.findUniqueOrThrow({ where: { id: ref.id } });
    expectState(
      [
        "REQUESTED",
        "MATCHING",
        "ASSIGNMENT_PENDING",
        "ASSIGNED",
        "CANCELLED",
      ].includes(p.state),
    );
    if (p.state !== "CANCELLED")
      await unassign(tx, p, "CANCELLED", actor, correlation);
  }
  await tx.processed.createMany({
    data: [{ id: "cancel-order:" + orderId }],
    skipDuplicates: true,
  });
}
