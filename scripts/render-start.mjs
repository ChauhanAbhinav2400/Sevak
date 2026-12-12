import { spawn } from "node:child_process";

const service = process.argv[2] || process.env.SERVICE_NAME;
if (!service || service === "api-gateway")
  throw new Error("Pass a backend service name to render-start.mjs");
process.env.SERVICE_NAME = service;

const database = service.replaceAll("-", "_");
const password = process.env[database.toUpperCase() + "_DB_PASSWORD"];
const host = process.env.POSTGRES_HOST;
if (!host || !password) throw new Error("Render database settings are missing");
process.env.DATABASE_URL = `postgresql://sevak_${database}:${encodeURIComponent(password)}@${host}:5432/sevak_${database}`;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let migrated = false;
for (let attempt = 1; attempt <= 30 && !migrated; attempt += 1) {
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/migrate.mjs"], {
      stdio: "inherit",
      env: process.env,
    });
    child.once("error", reject);
    child.once("exit", (code) => resolve(code));
  });
  migrated = result === 0;
  if (!migrated && attempt < 30) {
    console.warn(`Database is not ready; retrying migration (${attempt}/30).`);
    await pause(2000);
  }
}
if (!migrated) throw new Error("Database migration did not complete");

const app = spawn("pnpm", ["--filter", `@sevak/${service}`, "start"], {
  stdio: "inherit",
  env: process.env,
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => app.kill(signal));
app.once("error", (error) => {
  console.error("Could not start the service", error.message);
  process.exitCode = 1;
});
app.once("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
