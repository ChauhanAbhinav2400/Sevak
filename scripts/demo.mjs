import { existsSync, writeFileSync } from "node:fs";
import { localDefaults } from "./defaults.mjs";
const dest = ".env.demo";
if (existsSync(dest)) {
  console.log("Using existing .env.demo");
  process.exit(0);
}
const base = localDefaults();
const demo = {
  ...base,
  NODE_ENV: "development",
  SEVAK_DEMO_MODE: "true",
  NEXT_PUBLIC_DEMO_MODE: "true",
  FIREBASE_PROJECT_ID: "demo-sevak",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-sevak",
  NEXT_PUBLIC_FIREBASE_API_KEY: "demo-local-key",
  NEXT_PUBLIC_FIREBASE_APP_ID: "1:100:web:demo",
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "localhost",
  NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL: "http://localhost:9099",
  FIREBASE_PRIVATE_KEY: "",
  FIREBASE_CLIENT_EMAIL: "",
  AWS_ACCESS_KEY_ID: "",
  AWS_SECRET_ACCESS_KEY: "",
  GEOAPIFY_API_KEY: "",
};
writeFileSync(
  dest,
  Object.entries(demo)
    .map(([k, v]) => k + "=" + v)
    .join("\n") + "\n",
  { flag: "wx", mode: 0o600 },
);
console.log("Created .env.demo");
