import { spawn } from "node:child_process";
import { parse } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../apps/web/package.json", import.meta.url),
);
const mode = process.argv[2] || "dev";
const file = process.env.DOTENV_CONFIG_PATH || ".env";
const config = Object.fromEntries(
  Object.entries(existsSync(file) ? parse(readFileSync(file)) : {}).filter(
    ([k]) => k.startsWith("NEXT_PUBLIC_") || k === "API_GATEWAY_URL",
  ),
);
const singleService = process.env.SEVAK_SINGLE_SERVICE === "true";
const childEnv = singleService
  ? Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) =>
          key.startsWith("NEXT_PUBLIC_") ||
          ["API_GATEWAY_URL", "NODE_ENV", "PORT", "WEB_PORT"].includes(key),
      ),
    )
  : { ...config, ...process.env };
const child = spawn(
  process.execPath,
  [
    require.resolve("next/dist/bin/next"),
    mode,
    ...(mode === "build"
      ? ["--webpack"]
      : ["-p", process.env.WEB_PORT || process.env.PORT || "3000"]),
  ],
  {
    cwd: new URL("../apps/web", import.meta.url),
    env: {
      ...childEnv,
      NEXT_TELEMETRY_DISABLED: "1",
      NODE_ENV: mode === "dev" ? "development" : "production",
    },
    stdio: "inherit",
  },
);
process.on("SIGINT", () => child.kill("SIGINT"));
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
