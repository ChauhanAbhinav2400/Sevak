import "dotenv/config";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { migrate } from "./migrate.mjs";

const names = JSON.parse(
  readFileSync(new URL("../docs/services.json", import.meta.url), "utf8"),
);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const required = ["DATABASE_URL", "REDIS_URL", "CODE_SECRET"];
for (const key of required)
  if (!process.env[key]) throw new Error(`Missing required setting ${key}`);

if (!process.env.WEB_ORIGIN && process.env.RENDER_EXTERNAL_HOSTNAME)
  process.env.WEB_ORIGIN = `https://${process.env.RENDER_EXTERNAL_HOSTNAME}`;
if (!process.env.WEB_ORIGIN)
  throw new Error("Set WEB_ORIGIN or deploy this service on Render");

process.env.NODE_ENV = "production";
process.env.SEVAK_DEMO_MODE = "false";
process.env.SEVAK_SINGLE_SERVICE = "true";
process.env.S3_BUCKET ||= "sheharmitra";
process.env.S3_REGION ||= "ap-south-1";
process.env.SERVICE_SECRET ||= randomBytes(32).toString("hex");
process.env.PORT ||= "10000";
process.env.WEB_PORT = process.env.PORT;
process.env.API_GATEWAY_URL = "http://127.0.0.1:4000";

let migrated = false;
for (let attempt = 1; attempt <= 10 && !migrated; attempt += 1) {
  try {
    for (const name of names)
      await migrate(name, process.env.DATABASE_URL, true);
    migrated = true;
  } catch (error) {
    if (attempt === 10) throw error;
    console.warn(`Database is not ready; retrying migrations (${attempt}/10).`);
    await pause(3000);
  }
}

const backend = spawn(
  process.execPath,
  [fileURLToPath(new URL("../dist/scripts/monolith.js", import.meta.url))],
  { stdio: "inherit", env: process.env },
);
const web = spawn(
  process.execPath,
  [fileURLToPath(new URL("./web.mjs", import.meta.url)), "start"],
  { stdio: "inherit", env: process.env },
);
const children = [backend, web];
let stopping = false;
function stop(code = 0, signal) {
  if (stopping) return;
  stopping = true;
  for (const child of children)
    if (child.exitCode === null && child.signalCode === null)
      child.kill(signal || "SIGTERM");
  process.exitCode = code;
}
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => stop(0, signal));
for (const child of children) {
  child.once("error", (error) => {
    console.error("Application process failed to start", error.message);
    stop(1);
  });
  child.once("exit", (code, signal) => {
    if (!stopping) stop(code ?? (signal ? 1 : 0), signal || undefined);
  });
}
