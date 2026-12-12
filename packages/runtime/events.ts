import * as amqp from "amqplib";
import { db, type Tx } from "./db";
import { settings } from "./auth";
export type DomainEvent = {
  id: string;
  kind: string;
  entity: string;
  version: 1;
  timestamp: string;
  correlation: string;
  payload: any;
};
export type EventHandlers = Record<
  string,
  (tx: Tx, event: DomainEvent) => Promise<unknown>
>;
// The event marker and the consumer's changes must commit together so retries can recover.
export async function applyEvent(
  tx: Tx,
  event: DomainEvent,
  handlers: EventHandlers,
  consumer = "",
) {
  const inserted = await tx.processed.createMany({
    data: [{ id: consumer ? consumer + ":" + event.id : event.id }],
    skipDuplicates: true,
  });
  if (inserted.count) await handlers[event.kind](tx, event);
}
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));
export async function workers(
  name: string,
  handlers: EventHandlers,
  stopped: () => boolean,
) {
  if (process.env.SEVAK_SINGLE_SERVICE === "true") {
    await databaseWorkers(name, handlers, stopped);
    return;
  }
  while (!stopped()) {
    let link: amqp.ChannelModel | undefined;
    try {
      link = await amqp.connect(settings("RABBITMQ_URL"));
      let live = true;
      link.on("error", () => {
        live = false;
      });
      link.on("close", () => {
        live = false;
      });
      const ch = await link.createConfirmChannel();
      ch.on("error", () => {
        live = false;
      });
      await ch.assertExchange("sevak.events", "topic", { durable: true });
      const queue = "sevak." + name;
      await ch.assertQueue(queue + ".dead", { durable: true });
      await ch.assertQueue(queue, {
        durable: true,
        arguments: {
          "x-dead-letter-exchange": "",
          "x-dead-letter-routing-key": queue + ".dead",
        },
      });
      for (const kind of Object.keys(handlers))
        await ch.bindQueue(queue, "sevak.events", kind);
      await ch.prefetch(4);
      await ch.consume(queue, async (msg) => {
        if (!msg) return;
        try {
          const event: DomainEvent = JSON.parse(msg.content.toString());
          await db.$transaction((tx) => applyEvent(tx, event, handlers, name), {
            timeout: 25000,
          });
          ch.ack(msg);
        } catch {
          const attempt = Number(msg.properties.headers?.attempt || 0);
          if (attempt >= 5) {
            ch.nack(msg, false, false);
            return;
          }
          await pause(Math.min(8000, 250 * 2 ** attempt));
          try {
            await new Promise<void>((resolve, reject) =>
              ch.sendToQueue(
                queue,
                msg.content,
                { persistent: true, headers: { attempt: attempt + 1 } },
                (err) => (err ? reject(err) : resolve()),
              ),
            );
            ch.ack(msg);
          } catch {
            live = false;
          }
        }
      });
      while (live && !stopped()) {
        const rows = await db.outbox.findMany({
          where: { sent: null },
          orderBy: { createdAt: "asc" },
          take: 50,
        });
        for (const row of rows) {
          const event: DomainEvent = {
            id: row.id,
            kind: row.kind,
            entity: row.entity,
            correlation: row.correlation,
            version: 1,
            timestamp: row.createdAt.toISOString(),
            payload: row.payload,
          };
          await new Promise<void>((resolve, reject) =>
            ch.publish(
              "sevak.events",
              row.kind,
              Buffer.from(JSON.stringify(event)),
              { persistent: true, messageId: row.id },
              (err) => (err ? reject(err) : resolve()),
            ),
          );
          await db.outbox.update({
            where: { id: row.id },
            data: { sent: new Date() },
          });
        }
        await pause(rows.length ? 50 : 750);
      }
    } catch {
      if (!stopped())
        console.error(JSON.stringify({ service: name, event: "broker_retry" }));
    } finally {
      await link?.close().catch(() => {});
    }
    if (!stopped()) await pause(2000);
  }
}

async function databaseWorkers(
  name: string,
  handlers: EventHandlers,
  stopped: () => boolean,
) {
  const kinds = Object.keys(handlers);
  while (!stopped()) {
    try {
      const rows = await db.outbox.findMany({
        where: {
          kind: { in: kinds },
          NOT: { deliveredBy: { has: name } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 25,
      });
      for (const row of rows) {
        if (stopped()) break;
        const event: DomainEvent = {
          id: row.id,
          kind: row.kind,
          entity: row.entity,
          correlation: row.correlation,
          version: 1,
          timestamp: row.createdAt.toISOString(),
          payload: row.payload,
        };
        await db.$transaction(async (tx) => {
          await applyEvent(tx, event, handlers, name);
          await tx.outbox.update({
            where: { id: row.id },
            data: { deliveredBy: { push: name } },
          });
        }, { timeout: 25000 });
      }
      await pause(rows.length ? 50 : 750);
    } catch {
      if (!stopped())
        console.error(JSON.stringify({ service: name, event: "outbox_retry" }));
      await pause(2000);
    }
  }
}
