import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Body,
  Req,
  Param,
} from "@nestjs/common";
import { z } from "zod";
import { db, lock, emit, json, type Tx } from "../../../packages/runtime/db";
import {
  user,
  only,
  call,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import {
  text,
  place,
  money,
  expectState,
  id,
} from "../../../packages/runtime/validation";
const request = z.object({
  shopId: id,
  items: z
    .array(
      z.object({
        description: text,
        quantity: z.number().int().min(1).max(999),
        unit: text,
      }),
    )
    .min(1)
    .max(40),
  destination: place,
  notes: z.string().max(1000).default(""),
  photoIds: z.array(id).max(4).default([]),
});
const quote = z.object({
  lines: z
    .array(
      z.object({
        description: text,
        quantity: z.number().int().min(1).max(999),
        unitPrice: money,
      }),
    )
    .min(1)
    .max(40),
  prepaid: z.boolean(),
});
const detail = {
  items: true,
  quotes: { orderBy: { revision: "desc" as const } },
  history: { orderBy: { createdAt: "asc" as const } },
};
export async function transition(
  tx: Tx,
  o: { id: string; state: string },
  actor: string,
  next: string,
  reason = "",
) {
  await tx.stateChange.create({
    data: { orderId: o.id, actor, previous: o.state, next, reason },
  });
  return tx.purchase.update({ where: { id: o.id }, data: { state: next } });
}
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return { orders: await db.purchase.count() };
  }

  @Get("internal/attachment/:id") async attachment(
    @Req() req: HttpRequest,
    @Param("id") mediaId: string,
  ) {
    only(req.context.source === "trust-safety");
    const uid = user(req).uid;
    const purchase = await db.purchase.findFirst({
      where: {
        photoIds: { has: id.parse(mediaId) },
        OR: [{ buyer: uid }, { seller: uid }],
      },
      select: { id: true },
    });
    return { allowed: Boolean(purchase) };
  }
  @Post("orders") async create(@Req() req: HttpRequest, @Body() body: unknown) {
    const a = user(req),
      v = request.parse(body);
    const shop = await call(
      "order",
      "bazaar",
      "GET",
      "/shops/" + v.shopId,
      req.context,
    );
    only(shop.ownerId !== a.uid);
    for (const id of v.photoIds) {
      const f = await call(
        "order",
        "trust-safety",
        "GET",
        "/internal/media/" + id,
        req.context,
      );
      only(f.owner === a.uid && f.purpose === "item" && f.state === "READY");
    }
    return db.$transaction(async (tx) => {
      const o = await tx.purchase.create({
        data: {
          buyer: a.uid,
          seller: shop.ownerId,
          shopId: shop.id,
          pickup: { name: shop.address, point: shop.point },
          destination: v.destination,
          notes: v.notes,
          photoIds: v.photoIds,
          items: { create: v.items },
        },
      });
      await emit(
        tx,
        "order.requested",
        o.id,
        { users: [o.seller] },
        req.context.correlation,
      );
      return o;
    });
  }
  @Get("orders") list(@Req() req: HttpRequest) {
    const uid = user(req).uid;
    return db.purchase.findMany({
      where: { OR: [{ buyer: uid }, { seller: uid }] },
      include: detail,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
  @Get("orders/:id") async get(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    const o = await db.purchase.findUniqueOrThrow({
      where: { id },
      include: detail,
    });
    only([o.buyer, o.seller].includes(user(req).uid));
    return o;
  }
  @Post("orders/:id/quote") async quote(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = quote.parse(body);
    return db.$transaction(async (tx) => {
      await lock(tx, id);
      const o = await tx.purchase.findUniqueOrThrow({ where: { id } });
      only(o.seller === a.uid);
      expectState(["REQUESTED", "QUOTED"].includes(o.state));
      const revision = o.revision + 1,
        total = money.parse(
          v.lines.reduce((n, l) => n + l.quantity * l.unitPrice, 0),
        );
      await tx.quote.create({
        data: {
          orderId: id,
          revision,
          lines: v.lines,
          total,
          prepaid: v.prepaid,
        },
      });
      await transition(tx, o, a.uid, "QUOTED");
      await emit(
        tx,
        "order.quoted",
        id,
        { users: [o.buyer] },
        req.context.correlation,
      );
      return tx.purchase.update({
        where: { id },
        data: { revision, prepaid: v.prepaid },
        include: detail,
      });
    });
  }
  @Post("orders/:id/action") async action(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = z
        .object({
          action: z.enum([
            "accept",
            "reject",
            "acknowledge",
            "prepare",
            "ready",
            "cancel",
            "approve-cancel",
          ]),
          revision: z.number().int().optional(),
          reason: z.string().max(300).default(""),
        })
        .parse(body);
    return db.$transaction(
      async (tx) => {
        await lock(tx, id);
        const o = await tx.purchase.findUniqueOrThrow({ where: { id } });
        only(a.uid === o.buyer || a.uid === o.seller);
        let next = o.state;
        switch (v.action) {
          case "accept":
            only(a.uid === o.buyer);
            expectState(
              o.state === "QUOTED" && o.revision === v.revision,
              "stale_quotation",
            );
            await tx.purchase.update({
              where: { id },
              data: { acceptedRevision: o.revision },
            });
            next = "CONFIRMED";
            break;
          case "acknowledge":
            only(a.uid === o.seller);
            expectState(["CONFIRMED", "PREPARING"].includes(o.state));
            return tx.purchase.update({
              where: { id },
              data: { acknowledged: true },
            });
          case "prepare":
            only(a.uid === o.seller);
            expectState(o.state === "CONFIRMED");
            next = "PREPARING";
            break;
          case "ready":
            only(a.uid === o.seller);
            expectState(
              o.state === "PREPARING" && (!o.prepaid || o.acknowledged),
            );
            next = "READY_FOR_PICKUP";
            break;
          case "reject":
            only(a.uid === o.seller);
            expectState(["REQUESTED", "QUOTED"].includes(o.state));
            next = "REJECTED";
            break;
          case "cancel":
            expectState(
              [
                "REQUESTED",
                "QUOTED",
                "CONFIRMED",
                "PREPARING",
                "READY_FOR_PICKUP",
              ].includes(o.state),
            );
            if (o.state === "READY_FOR_PICKUP")
              await call(
                "order",
                "delivery",
                "GET",
                "/internal/cancellation/" + o.id,
                req.context,
              );
            next = ["REQUESTED", "QUOTED"].includes(o.state)
              ? "CANCELLED"
              : "CANCEL_REQUESTED";
            break;
          case "approve-cancel":
            only(a.uid === o.seller);
            expectState(o.state === "CANCEL_REQUESTED");
            await call(
              "order",
              "delivery",
              "POST",
              "/internal/cancel-order",
              req.context,
              { orderId: id },
            );
            next = "CANCELLED";
            break;
        }
        const updated = await transition(tx, o, a.uid, next, v.reason);
        await emit(
          tx,
          "order." + next.toLowerCase(),
          id,
          {
            users: [o.buyer, o.seller],
            buyer: o.buyer,
            seller: o.seller,
            pickup: o.pickup,
            destination: o.destination,
            notes: json(o.notes),
          },
          req.context.correlation,
        );
        return updated;
      },
      { timeout: 20000 },
    );
  }
}
