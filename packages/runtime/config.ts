import { z } from "zod";
export function demoMedia() {
  return (
    process.env.SEVAK_DEMO_MODE === "true" &&
    process.env.NODE_ENV !== "production" &&
    process.env.FIREBASE_PROJECT_ID === "demo-sevak"
  );
}
const connection = z.string().url();
export function validateConfiguration(service: string) {
  // Retain the separate-host setup for the local and future multi-service mode.
  if (!process.env.REDIS_URL && process.env.REDIS_HOSTPORT)
    process.env.REDIS_URL = `redis://${process.env.REDIS_HOSTPORT}`;
  if (
    !process.env.RABBITMQ_URL &&
    process.env.RABBITMQ_HOST &&
    process.env.BROKER_PASSWORD
  )
    process.env.RABBITMQ_URL = `amqp://sevak:${encodeURIComponent(process.env.BROKER_PASSWORD)}@${process.env.RABBITMQ_HOST}:5672`;
  if (!process.env.WEB_ORIGIN && process.env.WEB_ORIGIN_HOST)
    process.env.WEB_ORIGIN = `https://${process.env.WEB_ORIGIN_HOST}`;
  if (
    service !== "api-gateway" &&
    !process.env.DATABASE_URL &&
    process.env.POSTGRES_HOST &&
    process.env.SERVICE_NAME
  ) {
    const database = process.env.SERVICE_NAME.replaceAll("-", "_");
    const password = process.env[database.toUpperCase() + "_DB_PASSWORD"];
    if (password)
      process.env.DATABASE_URL = `postgresql://sevak_${database}:${encodeURIComponent(password)}@${process.env.POSTGRES_HOST}:5432/sevak_${database}`;
  }
  const base = z
    .object({
      SERVICE_SECRET: z.string().min(32),
      REDIS_URL: connection,
      ...(process.env.SEVAK_SINGLE_SERVICE === "true"
        ? {}
        : { RABBITMQ_URL: connection }),
      NODE_ENV: z
        .enum(["development", "test", "production"])
        .default("development"),
    })
    .passthrough()
    .parse(process.env);
  if (
    process.env.SEVAK_DEMO_MODE === "true" &&
    process.env.FIREBASE_PROJECT_ID !== "demo-sevak"
  )
    throw Error("Demo mode requires the demo-sevak project");
  if (service !== "api-gateway") connection.parse(process.env.DATABASE_URL);
  if (["identity", "api-gateway", "notification"].includes(service))
    z.string().min(1).parse(process.env.FIREBASE_PROJECT_ID);
  if (service === "delivery") z.string().min(32).parse(process.env.CODE_SECRET);
  if (service === "trust-safety")
    z.object({
      S3_BUCKET: z.string().min(1),
      S3_REGION: z.string().min(1),
    }).parse(process.env);
  if (service === "geospatial" && process.env.SEVAK_DEMO_MODE !== "true")
    z.string().min(1).parse(process.env.GEOAPIFY_API_KEY);
  if (
    base.NODE_ENV === "production" &&
    (process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.SEVAK_DEMO_MODE === "true")
  )
    throw Error("Production requires live integrations");
  if (service === "api-gateway") connection.parse(process.env.WEB_ORIGIN);
}
