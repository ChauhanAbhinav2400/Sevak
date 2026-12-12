import { Queue, Worker } from "bullmq";
import { getMessaging } from "firebase-admin/messaging";
import { db } from "../../../packages/runtime/db";
import { settings, firebase } from "../../../packages/runtime/auth";
import type { EventHandlers } from "../../../packages/runtime/events";
const url = new URL(settings("REDIS_URL"));
const connection = {
  host: url.hostname,
  port: Number(url.port || 6379),
  username: decodeURIComponent(url.username) || undefined,
  password: decodeURIComponent(url.password) || undefined,
  ...(url.protocol === "rediss:" ? { tls: {} } : {}),
};
const queue = new Queue("sevak-push", { connection });
const worker = new Worker(
  "sevak-push",
  async (job) => {
    firebase();
    const device = await db.device.findUnique({
      where: { token: job.data.token },
    });
    if (!device?.enabled) return;
    try {
      await getMessaging().send({
        token: device.token,
        data: {
          title: "SEVAK (सेवक)",
          body:
            device.language === "hi"
              ? "नई सूचना देखने के लिए ऐप खोलें।"
              : "Open the app to read your update.",
          notice: job.data.notice,
        },
      });
    } catch (e: any) {
      if (e.code === "messaging/registration-token-not-registered")
        await db.device.deleteMany({ where: { token: device.token } });
      else throw e;
    }
  },
  { connection },
);
worker.on("error", () =>
  console.error(JSON.stringify({ event: "push_worker_error" })),
);
const kinds = [
  "order.requested",
  "order.quoted",
  "order.confirmed",
  "order.ready_for_pickup",
  "order.cancel_requested",
  "order.cancelled",
  "shop.reviewed",
  "ride.reserved",
  "ride.cancelled",
  "booking.confirmed",
  "booking.cancelled",
  "parcel.requested",
  "parcel.offered",
  "parcel.assigned",
  "parcel.picked_up",
  "parcel.delivered",
  "parcel.match",
  "parcel.cancelled",
  "parcel.rematching",
  "parcel.in_transit",
  "parcel.failed",
  "parcel.return_requested",
  "parcel.return_in_transit",
  "parcel.returned",
  "parcel.disputed",
  "report.resolved",
];
export const events: EventHandlers = Object.fromEntries(
  kinds.map((kind) => [
    kind,
    async (tx, e) => {
      for (const uid of new Set<string>(e.payload.users || [])) {
        const n = await tx.notice.create({
          data: { uid, kind, entity: e.entity },
        });
        await tx.outbox.create({
          data: {
            kind: "notice.push",
            entity: n.id,
            correlation: e.correlation,
            payload: { uid },
          },
        });
      }
    },
  ]),
);
events["notice.push"] = async (tx, e) => {
  const devices = await tx.device.findMany({
    where: { uid: e.payload.uid, enabled: true },
  });
  for (const d of devices)
    await queue.add(
      "push",
      { token: d.token, notice: e.entity },
      {
        jobId: e.entity + "-" + Buffer.from(d.token).toString("base64url"),
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: 2000,
        removeOnFail: 1000,
      },
    );
};
