import { z } from "zod";
import { ConflictException } from "@nestjs/common";
export const text = z.string().trim().min(1).max(300);
export const point = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-90).max(90),
]);
export const place = z.object({ name: text, point });
export const money = z.number().int().nonnegative().max(100000000);
export const dimensions = z.tuple([
  z.number().positive().max(2000),
  z.number().positive().max(2000),
  z.number().positive().max(2000),
]);
export const phone = z
  .string()
  .trim()
  .regex(/^(?:\+91)?[6-9]\d{9}$/)
  .transform((v) => (v.startsWith("+") ? v : "+91" + v));
export const id = z.string().uuid();
export const password = z.string().min(10).max(128);
export function expectState(
  condition: unknown,
  message = "invalid_transition",
): asserts condition {
  if (!condition) throw new ConflictException(message);
}
export const page = (v: unknown) =>
  z.coerce.number().int().min(0).max(10000).default(0).parse(v);
