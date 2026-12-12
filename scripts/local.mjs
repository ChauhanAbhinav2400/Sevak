import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { localDefaults } from "./defaults.mjs";
import { spawn } from "node:child_process";
import { parse } from "dotenv";
const names = JSON.parse(
  readFileSync(new URL("../docs/services.json", import.meta.url)),
);
const mode = process.argv[2],
  path = new URL("../.env", import.meta.url);
if (mode === "setup") {
  if (existsSync(path)) {
    console.log("Using existing .env");
    process.exit(0);
  }
  const env = localDefaults();
  writeFileSync(
    path,
    Object.entries(env)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { flag: "wx", mode: 0o600 },
  );
  console.log("Created .env with independent local credentials");
  process.exit(0);
}
if (!existsSync(process.env.DOTENV_CONFIG_PATH || path))
  throw Error("Run pnpm run setup or pnpm demo:setup first");
const env = {
  ...parse(readFileSync(process.env.DOTENV_CONFIG_PATH || path)),
  ...process.env,
};
const children = [];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  process.exitCode = code;
}
for (const [i, n] of [
  ...names,
  "api-gateway",
  ...(process.argv.includes("--services-only") ? [] : ["web"]),
].entries()) {
  const k = n.toUpperCase().replaceAll("-", "_");
  const args =
    n === "web"
      ? ["--filter", "@sevak/web", mode === "dev" ? "dev" : "start"]
      : [
          "exec",
          "tsx",
          ...(mode === "dev" ? ["watch"] : []),
          (n === "api-gateway" ? "apps/" : "services/") + n + "/src/main.ts",
        ];
  const child = spawn(process.execPath, [process.env.npm_execpath, ...args], {
    stdio: "inherit",
    env: {
      ...Object.fromEntries(
        Object.entries(env).filter(([key]) => {
          if (key in process.env) return true;
          if (n === "web")
            return key.startsWith("NEXT_PUBLIC_") || key === "API_GATEWAY_URL";
          if (
            key.endsWith("_PASSWORD") ||
            key.endsWith("_DATABASE_URL") ||
            key.startsWith("NEXT_PUBLIC_")
          )
            return false;
          if (key.startsWith("AWS_") || key.startsWith("S3_"))
            return n === "trust-safety";
          if (key === "CODE_SECRET") return n === "delivery";
          if (key.startsWith("FIREBASE_") && key !== "FIREBASE_PROJECT_ID")
            return ["api-gateway", "identity", "notification"].includes(n);
          if (key === "GEOAPIFY_API_KEY") return n === "geospatial";
          return true;
        }),
      ),
      SERVICE_NAME: n,
      DATABASE_URL: env[k + "_DATABASE_URL"] || "",
      PORT: String(n === "web" ? 3000 : n === "api-gateway" ? 4000 : 4101 + i),
      OTEL_SERVICE_NAME: n,
    },
  });
  children.push(child);
  child.on("exit", (code) => {
    if (!stopping) stop(code ?? 1);
  });
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
