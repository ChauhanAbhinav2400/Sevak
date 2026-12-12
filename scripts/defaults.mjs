import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { parse } from "dotenv";
const names = JSON.parse(
  readFileSync(new URL("../docs/services.json", import.meta.url)),
);
export function localDefaults() {
  const example = readFileSync(
    new URL("../.env.example", import.meta.url),
    "utf8",
  );
  const env = parse(example);
  for (const k of Object.keys(env))
    if (k.endsWith("_PASSWORD") || k.endsWith("_SECRET"))
      env[k] = randomBytes(32).toString("hex");
  for (const n of names) {
    const k = n.toUpperCase().replaceAll("-", "_"),
      u = "sevak_" + n.replaceAll("-", "_");
    env[k + "_DATABASE_URL"] =
      "postgresql://" +
      u +
      ":" +
      env[k + "_DB_PASSWORD"] +
      "@localhost:5432/" +
      u;
  }
  env.REDIS_URL = "redis://:" + env.REDIS_PASSWORD + "@localhost:6379";
  env.RABBITMQ_URL = "amqp://sevak:" + env.BROKER_PASSWORD + "@localhost:5672";

  return env;
}
