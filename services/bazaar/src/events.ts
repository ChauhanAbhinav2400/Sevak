import type { EventHandlers } from "../../../packages/runtime/events";
import { emit } from "../../../packages/runtime/db";
export const events: EventHandlers = {
  "moderation.shop": async (tx, e) => {
    const s = await tx.shop.update({
      where: { id: e.entity },
      data: { status: e.payload.state },
    });
    await emit(tx, "shop.reviewed", s.id, { users: [s.owner] }, e.correlation);
  },
};
