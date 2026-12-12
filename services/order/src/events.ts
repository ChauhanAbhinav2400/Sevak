import { type EventHandlers } from "../../../packages/runtime/events";
import { lock } from "../../../packages/runtime/db";
import { transition } from "./controller";
export const events: EventHandlers = {
  "parcel.delivered": async (tx, e) => {
    if (!e.payload.orderId) return;
    await lock(tx, e.payload.orderId);
    const o = await tx.purchase.findUnique({
      where: { id: e.payload.orderId },
    });
    if (o && ["READY_FOR_PICKUP", "CANCEL_REQUESTED"].includes(o.state))
      await transition(tx, o, "delivery", "FULFILLED");
  },
};
