import type { EventHandlers } from "../../../packages/runtime/events";
import { firebase } from "../../../packages/runtime/auth";
export const events: EventHandlers = {
  "moderation.account": async (tx, e) => {
    const active = e.payload.state === "ACTIVE";
    await tx.profile.update({ where: { uid: e.entity }, data: { active } });
    await firebase().updateUser(e.entity, { disabled: !active });
    if (!active) await firebase().revokeRefreshTokens(e.entity);
  },
};
