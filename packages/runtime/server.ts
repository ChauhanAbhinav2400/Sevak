import { validateConfiguration, demoMedia } from "./config";
import "reflect-metadata";
import {
  Module,
  Controller as NestController,
  Get,
  type Type,
  Catch,
  type ArgumentsHost,
  HttpException,
} from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { ZodError } from "zod";
import { json } from "express";
import { trace } from "@opentelemetry/api";
import type { Response, NextFunction } from "express";
import { db } from "./db";
import { verify, settings, type HttpRequest } from "./auth";
import { workers, type EventHandlers } from "./events";
@Catch()
export class Errors {
  catch(err: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const status =
      err instanceof ZodError
        ? 400
        : err instanceof HttpException
          ? err.getStatus()
          : err?.code === "P2025"
            ? 404
            : err?.code === "P2002"
              ? 409
              : 500;
    const message =
      err instanceof ZodError
        ? "invalid_input"
        : err instanceof HttpException
          ? err.message
          : status === 404
            ? "not_found"
            : status === 409
              ? "conflict"
              : "service_error";
    if (status === 500)
      console.error(
        JSON.stringify({
          event: "request_error",
          type: err?.name,
          code: err?.code,
        }),
      );
    res.status(status).json({
      statusCode: status,
      message,
      correlationId: res.getHeader("x-correlation-id"),
    });
  }
}
@NestController("health")
class Health {
  @Get() async read() {
    await db.$queryRaw`SELECT 1`;
    return { status: "ok" };
  }
}
export async function serve(
  name: string,
  port: number,
  controller: Type,
  handlers: EventHandlers,
  maintain?: () => Promise<void>,
) {
  validateConfiguration(name);
  for (const key of [
    "DATABASE_URL",
    "SERVICE_SECRET",
    ...(process.env.SEVAK_SINGLE_SERVICE === "true" ? [] : ["RABBITMQ_URL"]),
  ])
    settings(key);
  if (settings("SERVICE_SECRET").length < 32)
    throw new Error("SERVICE_SECRET must contain at least 32 characters");
  @Module({ controllers: [controller, Health] })
  class ServiceModule {}
  const app = await NestFactory.create(ServiceModule, {
    logger: ["error", "warn"],
    bodyParser: false,
  });
  if (name === "trust-safety" && demoMedia())
    app.use("/uploads/:id/finish", json({ limit: "7mb" }));
  app.use(json({ limit: "256kb" }));
  app.use((req: HttpRequest, res: Response, next: NextFunction) => {
    if (req.path === "/health") return next();
    try {
      req.context = verify(req, name);
      res.setHeader("x-correlation-id", req.context.correlation);
      res.setHeader("Cache-Control", "no-store");
      trace
        .getActiveSpan()
        ?.setAttribute("sevak.correlation_id", req.context.correlation);
      next();
    } catch {
      res.status(401).json({ message: "unauthorized" });
    }
  });
  app.useGlobalFilters(new Errors());
  const spec = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle("SEVAK " + name)
      .setVersion("1")
      .build(),
  );
  app
    .getHttpAdapter()
    .get("/openapi.json", (_req: any, res: Response) => res.json(spec));
  await db.$connect();
  await app.listen(
    process.env.SEVAK_SINGLE_SERVICE === "true"
      ? port
      : Number(process.env.PORT) || port,
    "0.0.0.0",
  );
  let stopping = false;
  let maintaining = false;
  const timer = setInterval(async () => {
    if (!maintain || maintaining || stopping) return;
    maintaining = true;
    try {
      await maintain();
    } catch {
      console.error(
        JSON.stringify({ service: name, event: "maintenance_retry" }),
      );
    } finally {
      maintaining = false;
    }
  }, 30000);
  void workers(name, handlers, () => stopping);
  async function close() {
    stopping = true;
    clearInterval(timer);
    await app.close();
    await db.$disconnect();
    process.exit(0);
  }
  process.on("SIGTERM", close);
  process.on("SIGINT", close);
}
