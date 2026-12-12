import { db, lock, emit } from "../../../packages/runtime/db";
export async function maintainRides() {
  const expired = await db.reservation.findMany({
    where: { state: "PENDING", expires: { lt: new Date() } },
    take: 100,
  });
  for (const ref of expired)
    await db.$transaction(async (tx) => {
      await lock(tx, ref.tripId);
      const count = await tx.reservation.updateMany({
        where: { id: ref.id, state: "PENDING", expires: { lt: new Date() } },
        data: { state: "EXPIRED" },
      });
      if (count.count)
        await emit(
          tx,
          "booking.cancelled",
          ref.id,
          { users: [ref.actor] },
          crypto.randomUUID(),
        );
    });
}
