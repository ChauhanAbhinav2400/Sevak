import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import {
  ForbiddenException,
  UnauthorizedException,
  BadGatewayException,
  HttpException,
} from "@nestjs/common";
import type { Request } from "express";
import {
  getApps,
  initializeApp,
  applicationDefault,
  cert,
} from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import services from "../../docs/services.json";
export type Actor = {
  uid: string;
  admin: boolean;
  phone?: string;
  provider?: string;
  authTime?: number;
};
export type Context = {
  actor: Actor | null;
  source: string;
  correlation: string;
};
export type HttpRequest = Request & { context: Context };
export function firebase() {
  if (!getApps().length) {
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const key = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
    const credential = key
      ? cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: key,
        })
      : applicationDefault();
    initializeApp({ projectId, credential });
  }
  return getAuth();
}
export function user(req: HttpRequest) {
  if (!req.context.actor) throw new UnauthorizedException();
  return req.context.actor;
}
export function admin(req: HttpRequest) {
  if (!user(req).admin) throw new ForbiddenException();
  return user(req);
}
export function internal(req: HttpRequest, ...allowed: string[]) {
  if (!allowed.includes(req.context.source)) throw new ForbiddenException();
}
export function only(condition: unknown) {
  if (!condition) throw new ForbiddenException();
}
export function settings(key: string) {
  const v = process.env[key];
  if (!v) throw new Error("Missing configuration " + key);
  return v;
}
function signature(
  target: string,
  method: string,
  path: string,
  raw: string,
  context: string,
  when: string,
) {
  const digest = createHash("sha256").update(raw).digest("hex");
  return createHmac("sha256", settings("SERVICE_SECRET"))
    .update([target, method, path, digest, context, when].join("\n"))
    .digest("hex");
}
export function verify(req: Request, target: string): Context {
  const ctx = req.get("x-sevak-context") || "",
    when = req.get("x-sevak-date") || "",
    got = req.get("x-sevak-signature") || "";
  const raw =
    req.method === "GET" || req.method === "HEAD" || !req.body
      ? ""
      : JSON.stringify(req.body);
  const sig = signature(target, req.method, req.originalUrl, raw, ctx, when);
  if (
    !/^\d{13}$/.test(when) ||
    Math.abs(Date.now() - Number(when)) > 30000 ||
    !/^[a-f0-9]{64}$/.test(got) ||
    !timingSafeEqual(Buffer.from(sig), Buffer.from(got))
  )
    throw new UnauthorizedException();
  return JSON.parse(Buffer.from(ctx, "base64url").toString());
}
export function serviceUrl(name: string) {
  const idx = services.indexOf(name);
  if (idx < 0) throw new Error("Unknown service");
  return (
    process.env[name.toUpperCase().replaceAll("-", "_") + "_URL"] ||
    (process.env[name.toUpperCase().replaceAll("-", "_") + "_HOST"]
      ? `http://${process.env[name.toUpperCase().replaceAll("-", "_") + "_HOST"]}:${4101 + idx}`
      : undefined) ||
    "http://127.0.0.1:" + String(4101 + idx)
  );
}
export function background(source: string): Context {
  return { source, actor: null, correlation: randomUUID() };
}
export async function call<T = any>(
  source: string,
  target: string,
  method: string,
  path: string,
  context: Context,
  body?: unknown,
): Promise<T> {
  const raw = body === undefined ? "" : JSON.stringify(body);
  const ctx = Buffer.from(JSON.stringify({ ...context, source })).toString(
    "base64url",
  );
  const when = String(Date.now());
  let response: Response;
  try {
    response = await fetch(serviceUrl(target) + path, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: {
        "content-type": "application/json",
        "x-sevak-context": ctx,
        "x-sevak-date": when,
        "x-sevak-signature": signature(target, method, path, raw, ctx, when),
      },
      body: raw || undefined,
    });
  } catch {
    throw new BadGatewayException("service_unavailable");
  }
  const data = await response
    .json()
    .catch(() => ({ message: "service_unavailable" }));
  if (!response.ok) throw new HttpException(data, response.status);
  return data as T;
}
