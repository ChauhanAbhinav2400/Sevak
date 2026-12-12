import {
  Controller as Nest,
  Get,
  Post,
  Body,
  Req,
  Param,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import sharp from "sharp";
import { db, lock, emit } from "../../../packages/runtime/db";
import {
  admin,
  user,
  internal,
  only,
  call,
  settings,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import { id, text, expectState } from "../../../packages/runtime/validation";
import services from "../../../docs/services.json";
import { demoMedia } from "../../../packages/runtime/config";
const bucket = () => settings("S3_BUCKET");
const s3 = new S3Client({
  region: process.env.S3_REGION || "ap-south-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: Boolean(process.env.S3_ENDPOINT),
});
const maxBytes = 5 * 1024 * 1024;
@Nest()
export class Controller {
  @Get("internal/vehicle/:id") async vehicle(
    @Req() r: HttpRequest,
    @Param("id") id: string,
  ) {
    internal(r, "ride");
    return (
      (await db.decision.findFirst({
        where: { kind: "vehicle", subject: id },
        orderBy: { createdAt: "desc" },
      })) ?? { state: "PENDING" }
    );
  }
  @Get("admin") async dashboard(@Req() r: HttpRequest) {
    admin(r);
    const [shops, vehicles, reports, decisions, metrics] = await Promise.all([
      call("trust-safety", "bazaar", "GET", "/internal/list", r.context),
      call("trust-safety", "ride", "GET", "/internal/vehicles", r.context),
      db.report.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
      db.decision.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
      Promise.all(
        services
          .filter((s) => s !== "trust-safety")
          .map(async (s) => [
            s,
            await call(
              "trust-safety",
              s,
              "GET",
              "/internal/metrics",
              r.context,
            ),
          ]),
      ),
    ]);
    return {
      shops,
      vehicles,
      reports,
      decisions,
      metrics: Object.fromEntries(metrics),
    };
  }
  @Post("decisions") async decide(
    @Req() r: HttpRequest,
    @Body() body: unknown,
  ) {
    const a = admin(r),
      v = z
        .object({
          kind: z.enum(["shop", "vehicle", "report", "account"]),
          subject: text,
          state: z.enum([
            "VERIFIED",
            "REJECTED",
            "SUSPENDED",
            "RESOLVED",
            "ACTIVE",
          ]),
          reason: text,
        })
        .parse(body);
    const states = {
      shop: ["VERIFIED", "REJECTED", "SUSPENDED"],
      vehicle: ["VERIFIED", "REJECTED", "SUSPENDED"],
      account: ["ACTIVE", "SUSPENDED"],
      report: ["RESOLVED"],
    };
    expectState(states[v.kind].includes(v.state));
    return db.$transaction(async (tx) => {
      const d = await tx.decision.create({ data: { ...v, actor: a.uid } });
      if (v.kind === "report") {
        const report = await tx.report.update({
          where: { id: v.subject },
          data: { state: v.state },
        });
        await emit(
          tx,
          "report.resolved",
          report.id,
          { users: [report.author] },
          r.context.correlation,
        );
      }
      if (["shop", "account"].includes(v.kind))
        await emit(
          tx,
          "moderation." + v.kind,
          v.subject,
          { state: v.state },
          r.context.correlation,
        );
      return d;
    });
  }
  @Post("reports") async report(@Req() r: HttpRequest, @Body() body: unknown) {
    const v = z
      .object({
        subject: text,
        details: z.string().min(8).max(2000),
        kind: z.enum(["COMPLAINT", "DISPUTE", "PROHIBITED_GOODS"]),
      })
      .parse(body);
    return db.report.create({ data: { ...v, author: user(r).uid } });
  }
  @Get("reviews") reviews(@Query("shopId") shopId: string) {
    return db.review.findMany({
      where: { shopId: id.parse(shopId) },
      select: { stars: true, comment: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
  }
  @Post("reviews") async review(@Req() r: HttpRequest, @Body() body: unknown) {
    const a = user(r),
      v = z
        .object({
          orderId: id,
          stars: z.number().int().min(1).max(5),
          comment: z.string().max(600),
        })
        .parse(body);
    const order = await call(
      "trust-safety",
      "order",
      "GET",
      "/orders/" + v.orderId,
      r.context,
    );
    only(order.buyer === a.uid && order.state === "FULFILLED");
    return db.review.create({
      data: { ...v, author: a.uid, shopId: order.shopId },
    });
  }
  @Post("uploads") async upload(@Req() r: HttpRequest, @Body() body: unknown) {
    const uid = user(r).uid,
      v = z
        .object({
          purpose: z.enum([
            "shop",
            "item",
            "packing",
            "delivery",
            "verification",
          ]),
          mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
          size: z.number().int().positive().max(maxBytes),
        })
        .parse(body);
    const key = "sevak/" + v.purpose + "/" + randomUUID() + ".webp";
    const a = await db.$transaction(async (tx) => {
      await lock(tx, uid);
      expectState(
        (await tx.attachment.count({
          where: {
            owner: uid,
            createdAt: { gt: new Date(Date.now() - 86400000) },
          },
        })) < 30,
        "daily_upload_limit",
      );
      return tx.attachment.create({ data: { ...v, owner: uid, key } });
    });
    if (demoMedia()) return { id: a.id, localDemo: true };
    const post = await createPresignedPost(s3, {
      Bucket: bucket(),
      Key: "sevak/staging/" + a.id,
      Expires: 180,
      Fields: { "Content-Type": v.mime },
      Conditions: [
        ["content-length-range", v.size, v.size],
        ["eq", "$Content-Type", v.mime],
      ],
    });
    return { id: a.id, ...post };
  }
  @Post("uploads/:id/finish") async finish(
    @Req() r: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = await db.attachment.findFirstOrThrow({
      where: { id, owner: user(r).uid },
    });
    if (a.state === "READY") return { id, state: a.state };
    const key = "sevak/staging/" + id;
    let source: Uint8Array;
    if (demoMedia()) {
      const encoded = z
        .object({
          image: z
            .string()
            .min(4)
            .max(Math.ceil(maxBytes / 3) * 4),
        })
        .parse(body);
      expectState(a.createdAt.getTime() + 180000 > Date.now(), "grant_expired");
      source = Buffer.from(encoded.image, "base64");
    } else {
      const got = await s3.send(
        new GetObjectCommand({ Bucket: bucket(), Key: key }),
      );
      expectState(
        got.ContentLength === a.size && got.Body && got.ContentType === a.mime,
      );
      source = await got.Body.transformToByteArray();
    }
    expectState(source.byteLength === a.size);
    const image = sharp(source, {
      limitInputPixels: 24000000,
    });
    const meta = await image.metadata().catch(() => null);
    expectState(meta, "invalid_image");
    expectState("image/" + meta.format === a.mime);
    const bytes = await image
      .rotate()
      .resize({
        width: 1800,
        height: 1800,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 85 })
      .toBuffer();
    if (demoMedia()) {
      await db.$transaction(async (tx) => {
        await lock(tx, id);
        await tx.$executeRaw`INSERT INTO "DemoMedia" ("attachmentId",image) VALUES (${id},${bytes}) ON CONFLICT DO NOTHING`;
        await tx.attachment.update({ where: { id }, data: { state: "READY" } });
      });
      return { id, state: "READY" };
    }
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket(),
        Key: a.key,
        ContentType: "image/webp",
        Body: bytes,
      }),
    );
    await db.attachment.update({ where: { id }, data: { state: "READY" } });
    await s3.send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
    return { id, state: "READY" };
  }
  @Get("uploads/:id") async download(
    @Req() r: HttpRequest,
    @Param("id") id: string,
  ) {
    const a = await db.attachment.findFirstOrThrow({
      where: { id, state: "READY" },
    });
    only(
      a.owner === r.context.actor?.uid ||
        r.context.actor?.admin ||
        (a.purpose === "item" &&
          !!r.context.actor &&
          (
            await call(
              "trust-safety",
              "order",
              "GET",
              "/internal/attachment/" + id,
              r.context,
            )
          ).allowed) ||
        (a.purpose === "shop" &&
          (await call(
            "trust-safety",
            "bazaar",
            "GET",
            "/internal/public-image/" + id,
            r.context,
          ).then((x) => x.published))),
    );
    if (demoMedia()) {
      const [stored] = await db.$queryRaw<
        { image: Uint8Array }[]
      >`SELECT image FROM "DemoMedia" WHERE "attachmentId"=${id}`;
      expectState(stored, "missing_media");
      return {
        url:
          "data:image/webp;base64," +
          Buffer.from(stored.image).toString("base64"),
      };
    }
    return {
      url: await getSignedUrl(
        s3,
        new GetObjectCommand({ Bucket: bucket(), Key: a.key }),
        { expiresIn: 120 },
      ),
    };
  }
  @Get("internal/media/:id") async media(
    @Req() r: HttpRequest,
    @Param("id") id: string,
  ) {
    internal(r, "bazaar", "ride", "order");
    return db.attachment.findUniqueOrThrow({
      where: { id },
      select: { owner: true, purpose: true, state: true },
    });
  }
}
