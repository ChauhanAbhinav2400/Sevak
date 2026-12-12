import "dotenv/config";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import {
  applyEvent,
  type DomainEvent,
  type EventHandlers,
} from "../../packages/runtime/events";

test("consumer rollback, retry after service failure and concurrent duplicate delivery", async () => {
  assert.equal(process.env.FIREBASE_PROJECT_ID, "demo-sevak");
  assert.equal(process.env.SEVAK_DEMO_MODE, "true");
  const url = process.env.NOTIFICATION_DATABASE_URL!;
  assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
  const client = new PrismaClient({
    datasourceUrl: url,
    transactionOptions: { maxWait: 15000, timeout: 15000 },
  });
  const event: DomainEvent = {
    id: crypto.randomUUID(),
    kind: "test.notice",
    version: 1,
    entity: crypto.randomUUID(),
    payload: {},
    timestamp: new Date().toISOString(),
    correlation: crypto.randomUUID(),
  };
  const filter = {
    uid: "demo-test-event",
    kind: event.kind,
    entity: event.entity,
  };
  const run = (handlers: EventHandlers) =>
    client.$transaction((tx) => applyEvent(tx, event, handlers));
  try {
    await assert.rejects(
      run({
        [event.kind]: async (tx) => {
          await tx.notice.create({ data: filter });
          throw Error("simulated downstream outage");
        },
      }),
      /simulated downstream outage/,
    );
    assert.equal(await client.notice.count({ where: filter }), 0);
    assert.equal(await client.processed.count({ where: { id: event.id } }), 0);
    const recovered: EventHandlers = {
      [event.kind]: async (tx) => tx.notice.create({ data: filter }),
    };
    await Promise.all([run(recovered), run(recovered)]);
    await run(recovered);
    assert.equal(await client.notice.count({ where: filter }), 1);
    assert.equal(await client.processed.count({ where: { id: event.id } }), 1);
  } finally {
    await client.$transaction([
      client.notice.deleteMany({ where: filter }),
      client.processed.deleteMany({ where: { id: event.id } }),
    ]);
    await client.$disconnect();
  }
});
