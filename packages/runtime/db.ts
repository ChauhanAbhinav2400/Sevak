import { PrismaClient, Prisma } from "@prisma/client";
export const db = new PrismaClient();
export type Tx = Prisma.TransactionClient;
export type Json = Prisma.InputJsonValue;
export const json = (value: unknown) => value as Json;
export async function lock(tx: Tx, resource: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${resource},0))`;
}
export function emit(
  tx: Tx,
  kind: string,
  entity: string,
  payload: unknown,
  correlation: string,
) {
  return tx.outbox.create({
    data: { kind, entity, payload: json(payload), correlation },
  });
}
