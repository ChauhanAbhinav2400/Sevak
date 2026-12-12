import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Patch,
  Body,
  Req,
  Param,
  Query,
} from "@nestjs/common";
import { Prisma, type Shop } from "@prisma/client";
import { z } from "zod";
import { db, emit } from "../../../packages/runtime/db";
import {
  user,
  internal,
  only,
  call,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import {
  text,
  phone,
  point,
  page,
  expectState,
} from "../../../packages/runtime/validation";
const productFields = z.object({
  name: text,
  description: z.string().trim().max(500).default(""),
  pricePaise: z
    .number()
    .int()
    .nonnegative()
    .max(100000000)
    .nullable()
    .optional(),
  unit: z.string().trim().max(40).default(""),
  imageId: z.string().uuid(),
});
const listing = z.object({
  name: text,
  category: text,
  secondary: z.array(text).max(3).default([]),
  description: z.string().min(5).max(1600),
  hub: text,
  address: text,
  landmark: text,
  point,
  phone,
  whatsapp: phone.optional(),
  publishContact: z.boolean(),
  hours: text,
  images: z.array(z.string().uuid()).max(6).default([]),
  draft: z.boolean().default(false),
});
function publicShop(s: Awaited<ReturnType<typeof db.shop.findFirstOrThrow>>) {
  const { phone, whatsapp, owner, ...rest } = s;
  return {
    ...rest,
    ...(s.publishContact ? { phone, whatsapp } : {}),
    ownerId: owner,
  };
}
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return { shops: await db.shop.count() };
  }

  @Get("shops") async browse(@Query() q: Record<string, string>) {
    const term = q.q?.trim().slice(0, 100) || "";
    const category = q.category?.slice(0, 80) || "";
    const hub = q.hub?.trim().slice(0, 150) || "";
    const location =
      q.lon !== undefined || q.lat !== undefined
        ? point.parse([Number(q.lon), Number(q.lat)])
        : null;
    const distance = location
      ? z.coerce.number().positive().max(500).default(30).parse(q.km)
      : null;
    // The bazaar database doesn't require PostGIS. Use great-circle distances in kilometres.
    const km = location
      ? Prisma.sql`12742 * asin(sqrt(least(1.0,
      power(sin(radians((point->>1)::float8 - ${location[1]}::float8)/2),2) +
      cos(radians(${location[1]}::float8))*cos(radians((point->>1)::float8))*
      power(sin(radians((point->>0)::float8 - ${location[0]}::float8)/2),2)
    )))`
      : Prisma.sql`NULL::float8`;
    const rows = await db.$queryRaw<Shop[]>`
      WITH candidates AS (
       SELECT *, ${km} AS "distanceKm",
         regexp_match(hours, '^([01][0-9]|2[0-3]):([0-5][0-9]) *[-–] *([01][0-9]|2[0-3]):([0-5][0-9])$') AS times
       FROM "Shop" WHERE status='VERIFIED'
         AND position(lower(${hub}) in lower(hub)) > 0
         AND (${category}='' OR category=${category} OR ${category}=ANY(secondary))
         AND position(lower(${term}) in lower(concat_ws(' ',name,category,array_to_string(secondary,' '),description,hub)))>0
      ), hours_today AS (
        SELECT *, make_time(times[1]::int,times[2]::int,0) AS opens,
          make_time(times[3]::int,times[4]::int,0) AS closes,
          (now() AT TIME ZONE 'Asia/Kolkata')::time AS local_time
        FROM candidates
      )
      SELECT id,owner,name,category,secondary,description,hub,address,landmark,point,phone,whatsapp,"publishContact",hours,images,status,"createdAt","distanceKm"
      FROM hours_today
      WHERE (${distance}::float8 IS NULL OR "distanceKm"<=${distance}::float8)
      AND (NOT ${q.open === "true"} OR (times IS NOT NULL AND CASE WHEN opens<closes
        THEN local_time >= opens AND local_time < closes
        ELSE local_time >= opens OR local_time < closes END))
      ORDER BY "distanceKm" NULLS LAST, name, id LIMIT 40 OFFSET ${page(q.offset)}`;
    return rows.map(publicShop);
  }
  @Get("internal/public-image/:id") async publicImage(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    internal(req, "trust-safety");
    return {
      published: Boolean(
        await db.shop.findFirst({
          where: {
            status: "VERIFIED",
            OR: [
              { images: { has: id } },
              { products: { some: { imageId: id, active: true } } },
            ],
          },
          select: { id: true },
        }),
      ),
    };
  }
  @Get("mine") mine(@Req() req: HttpRequest) {
    return db.shop.findMany({ where: { owner: user(req).uid } });
  }
  @Get("shops/:id") async get(@Param("id") id: string) {
    return publicShop(
      await db.shop.findFirstOrThrow({ where: { id, status: "VERIFIED" } }),
    );
  }
  @Get("shops/:id/products") async products(@Param("id") shopId: string) {
    await db.shop.findFirstOrThrow({
      where: { id: shopId, status: "VERIFIED" },
      select: { id: true },
    });
    return db.product.findMany({
      where: { shopId, active: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 12,
    });
  }
  @Get("mine/:shopId/products") async myProducts(
    @Req() req: HttpRequest,
    @Param("shopId") shopId: string,
  ) {
    await db.shop.findFirstOrThrow({
      where: { id: shopId, owner: user(req).uid },
      select: { id: true },
    });
    return db.product.findMany({
      where: { shopId },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      take: 100,
    });
  }
  @Post("shops/:shopId/products") async addProduct(
    @Req() req: HttpRequest,
    @Param("shopId") shopId: string,
    @Body() body: unknown,
  ) {
    const owner = user(req),
      v = productFields.parse(body);
    await db.shop.findFirstOrThrow({
      where: { id: shopId, owner: owner.uid, status: { not: "SUSPENDED" } },
      select: { id: true },
    });
    await this.checkProductImage(req, v.imageId);
    expectState(
      (await db.product.count({ where: { shopId, active: true } })) < 12,
      "product_limit_reached",
    );
    return db.product.create({ data: { ...v, shopId } });
  }
  @Patch("products/:id") async updateProduct(
    @Req() req: HttpRequest,
    @Param("id") productId: string,
    @Body() body: unknown,
  ) {
    const v = productFields
      .partial()
      .extend({ active: z.boolean().optional() })
      .parse(body);
    const existing = await db.product.findFirstOrThrow({
      where: {
        id: productId,
        shop: { owner: user(req).uid, status: { not: "SUSPENDED" } },
      },
    });
    if (v.imageId) await this.checkProductImage(req, v.imageId);
    if (v.active && !existing.active)
      expectState(
        (await db.product.count({
          where: { shopId: existing.shopId, active: true },
        })) < 12,
        "product_limit_reached",
      );
    return db.product.update({ where: { id: productId }, data: v });
  }
  @Post("shops") async create(@Req() req: HttpRequest, @Body() body: unknown) {
    const { draft, ...v } = listing.parse(body);
    await this.checkImages(req, v.images);
    return db.shop.create({
      data: {
        ...v,
        owner: user(req).uid,
        status: draft ? "DRAFT" : "SUBMITTED",
      },
    });
  }
  @Patch("shops/:id") async update(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { draft, ...v } = listing.parse(body);
    await this.checkImages(req, v.images);
    return db.shop.update({
      where: { id, owner: user(req).uid, status: { not: "SUSPENDED" } },
      data: {
        ...v,
        whatsapp: v.whatsapp ?? null,
        status: draft ? "DRAFT" : "SUBMITTED",
      },
    });
  }
  private async checkImages(req: HttpRequest, ids: string[]) {
    for (const id of ids) {
      const a = await call(
        "bazaar",
        "trust-safety",
        "GET",
        "/internal/media/" + id,
        req.context,
      );
      only(
        a.owner === user(req).uid &&
          a.purpose === "shop" &&
          a.state === "READY",
      );
    }
  }
  private async checkProductImage(req: HttpRequest, imageId: string) {
    const a = await call(
      "bazaar",
      "trust-safety",
      "GET",
      "/internal/media/" + imageId,
      req.context,
    );
    only(
      a.owner === user(req).uid && a.purpose === "shop" && a.state === "READY",
    );
  }
  @Get("internal/list") async pending(@Req() req: HttpRequest) {
    internal(req, "trust-safety");
    return db.shop.findMany({ where: { status: "SUBMITTED" }, take: 100 });
  }
  @Post("internal/decision/:id") async decide(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    internal(req, "trust-safety");
    const status = z
      .enum(["VERIFIED", "REJECTED", "SUSPENDED"])
      .parse(z.object({ state: z.string() }).parse(body).state);
    return db.$transaction(async (tx) => {
      const s = await tx.shop.update({ where: { id }, data: { status } });
      await emit(
        tx,
        "shop.reviewed",
        id,
        { users: [s.owner] },
        req.context.correlation,
      );
      return s;
    });
  }
}
