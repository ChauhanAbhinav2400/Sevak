import { lock, emit } from "../../../packages/runtime/db";
import { call, background } from "../../../packages/runtime/auth";
import type { EventHandlers } from "../../../packages/runtime/events";
import { assign, unassign } from "./workflow";
export const events: EventHandlers = {
  "order.ready_for_pickup": async (tx, e) => {
    await lock(tx, "order:" + e.entity);
    if (
      await tx.processed.findUnique({
        where: { id: "cancel-order:" + e.entity },
      })
    )
      return;
    const p = await tx.parcel.upsert({
      where: { orderId: e.entity },
      update: {},
      create: {
        orderId: e.entity,
        sender: e.payload.buyer,
        receiver: e.payload.buyer,
        handover: e.payload.seller,
        pickup: e.payload.pickup,
        destination: e.payload.destination,
        description: "",
        category: "",
        weight: 0,
        volume: 0,
        dimensions: [],
        ready: new Date(),
        fee: 0,
        state: "REQUESTED",
      },
    });
    await emit(
      tx,
      "parcel.requested",
      p.id,
      { users: [p.sender] },
      e.correlation,
    );
  },
  "parcel.assign": async (_tx, e) => {
    await assign(e.entity, e.correlation);
  },
  "parcel.release": async (_tx, e) => {
    await call(
      "delivery",
      "ride",
      "POST",
      "/internal/release",
      background("delivery"),
      e.payload,
    );
  },
  "ride.cancelled": async (tx, e) => {
    for (const key of e.payload.keys) {
      const a = await tx.assignment.findUnique({ where: { id: key } });
      if (!a) continue;
      await lock(tx, a.parcelId);
      const p = await tx.parcel.findUniqueOrThrow({
        where: { id: a.parcelId },
      });
      if (
        p.assignmentId === key &&
        ["ASSIGNED", "ASSIGNMENT_PENDING"].includes(p.state)
      )
        await unassign(tx, p, "MATCHING", "ride", e.correlation);
    }
  },
};
