import {
  validateConfiguration,
  demoMedia,
} from "../../../packages/runtime/config";
import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  All,
  Controller,
  Get,
  Module,
  Req,
  Res,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  HttpException,
} from "@nestjs/common";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import { NestFactory } from "@nestjs/core";
import { Redis } from "ioredis";
import type { Request, Response } from "express";
import { json } from "express";
import {
  background,
  call,
  firebase,
  settings,
  type Actor,
} from "../../../packages/runtime/auth";
import { Errors } from "../../../packages/runtime/server";
import services from "../../../docs/services.json";
const redis = new Redis(settings("REDIS_URL"));
const anonymous: Record<string, RegExp> = {
  bazaar: /^GET \/shops(?:\/[\w-]+(?:\/products)?)?$/,
  ride: /^GET \/(?:trips(?:\/[\w-]+)?|search)$/,
  geospatial: /^GET \/(?:places|autocomplete|geocode|reverse)$/,
  identity: /^POST \/login$/,
  "trust-safety": /^GET \/(?:reviews|uploads\/[a-zA-Z0-9-]+)$/,
};
@Controller()
class Gateway {
  @Get("openapi.json") async spec() {
    return publicSpec();
  }
  @Get("health") async health() {
    await redis.ping();
    return { status: "ok" };
  }
  @All("v1/:service/{*path}") async forward(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const target = String(req.params.service);
    const raw = req.originalUrl.split("?")[0];
    const path = raw.slice(("/v1/" + target).length);
    if (
      !services.includes(target) ||
      !/^\/[a-z0-9-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path) ||
      /^\/(?:internal|health)(?:\/|$)/.test(path)
    )
      throw new NotFoundException();
    const ipKey =
      "sevak:limit:" + req.ip + ":" + (target === "identity" ? path : "api");
    const count = await redis.eval(
      "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n",
      1,
      ipKey,
    );
    if (
      Number(count) >
      (target === "identity" && req.method === "POST" ? 12 : 180)
    )
      throw new HttpException("rate_limit", 429);
    let actor: Actor | null = null;
    const bearer = req.get("authorization");
    if (bearer) {
      try {
        const t = await firebase().verifyIdToken(
          bearer.replace(/^Bearer /, ""),
          true,
        );
        actor = {
          uid: t.uid,
          phone: t.phone_number,
          admin: t.admin === true,
          provider: t.firebase.sign_in_provider,
          authTime: t.auth_time,
        };
      } catch {
        throw new UnauthorizedException();
      }
    }
    if (!actor && !anonymous[target]?.test(req.method + " " + path))
      throw new UnauthorizedException();
    const ctx = {
      ...background("api-gateway"),
      actor,
      correlation: randomUUID(),
    };
    if (
      actor &&
      !(
        target === "identity" &&
        ["/profile", "/register", "/reset"].includes(path)
      )
    ) {
      const profile = await call(
        "api-gateway",
        "identity",
        "GET",
        "/internal/status",
        ctx,
      );
      if (!profile.active) throw new ForbiddenException();
    }
    res.status(req.method === "POST" ? 201 : 200);
    res.setHeader("x-correlation-id", ctx.correlation);
    res.setHeader("Cache-Control", "no-store");
    const query = req.originalUrl.includes("?")
      ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
      : "";
    return call(
      "api-gateway",
      target,
      req.method,
      path + query,
      ctx,
      ["GET", "HEAD"].includes(req.method) ? undefined : (req.body ?? {}),
    );
  }
}
@Module({ controllers: [Gateway] })
class GatewayModule {}
async function publicSpec() {
  const document = new DocumentBuilder()
    .setTitle("SEVAK (सेवक)")
    .setVersion("1")
    .addBearerAuth()
    .build();
  const paths: Record<string, any> = {};
  await Promise.all(
    services.map(async (name) => {
      const spec = await call(
        "api-gateway",
        name,
        "GET",
        "/openapi.json",
        background("api-gateway"),
      );
      for (const [path, ops] of Object.entries(spec.paths)) {
        if (path.startsWith("/internal/") || path === "/health") continue;
        paths["/v1/" + name + path] = Object.fromEntries(
          Object.entries(ops as object).map(([method, op]) => [
            method,
            {
              ...op,
              tags: [name],
              security: anonymous[name]?.test(method.toUpperCase() + " " + path)
                ? []
                : [{ bearer: [] }],
            },
          ]),
        );
      }
    }),
  );
  return { ...document, paths };
}
async function start() {
  validateConfiguration("api-gateway");
  settings("SERVICE_SECRET");
  settings("FIREBASE_PROJECT_ID");
  const app = await NestFactory.create(GatewayModule, { bodyParser: false });
  if (demoMedia())
    app.use("/v1/trust-safety/uploads/:id/finish", json({ limit: "7mb" }));
  app.use(json({ limit: "256kb" }));
  app.useGlobalFilters(new Errors());
  app.enableCors({
    origin: settings("WEB_ORIGIN"),
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["authorization", "content-type"],
  });
  SwaggerModule.setup("docs", app, () => publicSpec() as any, {
    swaggerOptions: { url: "/openapi.json" },
    raw: false,
  });
  await app.listen(
    process.env.SEVAK_SINGLE_SERVICE === "true"
      ? 4000
      : Number(process.env.PORT) || 4000,
    "0.0.0.0",
  );
}
export const ready = start();
