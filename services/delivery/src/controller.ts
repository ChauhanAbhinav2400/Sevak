import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Body,
  Param,
  Req,
  BadRequestException,
} from "@nestjs/common";
import { z } from "zod";
import { db, lock, emit } from "../../../packages/runtime/db";
import {
  user,
  only,
  internal,
  call,
  settings,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import {
  id,
  text,
  place,
  money,
  dimensions,
  expectState,
} from "../../../packages/runtime/validation";
import { open, valid, issue } from "./codes";
import { setState, unassign, cancelOrder } from "./workflow";
const details = z.object({
  description: text,
  category: z.enum(["parts", "clothing", "documents", "packaged-goods"]),
  weight: z.number().int().positive().max(100000000),
  dimensions,
  ready: z.coerce.date(),
  deadline: z.coerce.date().optional(),
  fee: money,
  declared: z.literal(true),
});
function cargo(input: unknown) {
  const v = details.parse(input);
  expectState(!v.deadline || v.deadline > v.ready);
  const { declared: _declared, ...rest } = v;
  return {
    ...rest,
    volume: Math.ceil(v.dimensions.reduce((a, b) => a * b, 1)),
  };
}
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    const [metrics] = await db.$queryRaw<Record<string, number | null>[]>`
      WITH first_match AS (
        SELECT "parcelId", min("createdAt") AS assigned FROM "ParcelChange" WHERE next='ASSIGNED' GROUP BY "parcelId"
      )
      SELECT count(*)::int deliveries,
        count(*) FILTER(WHERE p.state='DELIVERED')::int completed,
        round(100.0 * count(f.assigned)/nullif(count(*),0),1)::float8 AS "matchPercent",
        round(100.0 * count(*) FILTER(WHERE p.state='CANCELLED')/nullif(count(*),0),1)::float8 AS "cancelPercent",
        round(avg(p.fee) FILTER(WHERE p.state='DELIVERED'))::int AS "averageFee",
        round(avg(extract(epoch from f.assigned-p."createdAt"))/60,1)::float8 AS "matchMinutes"
      FROM "Parcel" p LEFT JOIN first_match f ON f."parcelId"=p.id`;
    return { ...metrics, assignments: await db.assignment.count() };
  }

  @Post("parcels") async create(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    const a = user(req);
    const destinations = z
      .object({ pickup: place, destination: place, receiver: text.optional() })
      .parse(body);
    return db.parcel.create({
      data: {
        ...cargo(body),
        ...destinations,
        receiver: destinations.receiver || a.uid,
        sender: a.uid,
        handover: a.uid,
      },
    });
  }
  @Post("parcels/:id/details") async details(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return db.parcel.update({
      where: { id, sender: user(req).uid, state: "REQUESTED" },
      data: { ...cargo(body), state: "MATCHING" },
    });
  }
  @Get("parcels") async list(@Req() req: HttpRequest) {
    const uid = user(req).uid;
    const assignments = await db.assignment.findMany({
      where: { driver: uid, state: { not: "CANCELLED" } },
      select: { id: true, driver: true },
    });
    const rows = await db.parcel.findMany({
      where: {
        OR: [
          { sender: uid },
          { receiver: uid },
          { handover: uid },
          { assignmentId: { in: assignments.map((a) => a.id) } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map((p) => ({
      ...p,
      driver: assignments.find((a) => a.id === p.assignmentId)?.driver,
    }));
  }
  @Get("parcels/:id/contact") async contact(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    const uid = user(req).uid;
    const p = await db.parcel.findUniqueOrThrow({ where: { id } });
    expectState(
      p.assignmentId &&
        [
          "ASSIGNED",
          "PICKED_UP",
          "IN_TRANSIT",
          "RETURN_REQUESTED",
          "RETURN_IN_TRANSIT",
        ].includes(p.state),
    );
    const assignment = await db.assignment.findUniqueOrThrow({
      where: { id: p.assignmentId },
    });
    only([p.sender, p.receiver, p.handover, assignment.driver].includes(uid));
    const partner =
      uid !== assignment.driver
        ? assignment.driver
        : ["ASSIGNED", "RETURN_REQUESTED", "RETURN_IN_TRANSIT"].includes(
              p.state,
            )
          ? p.handover
          : p.receiver;
    return call(
      "delivery",
      "identity",
      "GET",
      "/internal/contact/" + encodeURIComponent(partner),
      req.context,
    );
  }
  @Get("market") async market(@Req() req: HttpRequest) {
    user(req);
    const rows = await db.parcel.findMany({
      where: {
        state: "MATCHING",
        OR: [{ deadline: null }, { deadline: { gt: new Date() } }],
      },
      select: {
        id: true,
        category: true,
        weight: true,
        volume: true,
        ready: true,
        fee: true,
      },
      take: 60,
    });
    return rows;
  }
  @Get("parcels/:id/matches") async matches(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    const p = await db.parcel.findUniqueOrThrow({ where: { id } });
    only(p.sender === user(req).uid);
    expectState(p.state === "MATCHING");
    return this.search(req, p);
  }
  private search(req: HttpRequest, p: any, tripId?: string) {
    return call<any[]>(
      "delivery",
      "ride",
      "POST",
      "/internal/search",
      req.context,
      {
        tripId,
        pickup: p.pickup.point,
        drop: p.destination.point,
        seats: 0,
        weight: p.weight,
        volume: p.volume,
        dimensions: p.dimensions,
        parcels: 1,
        after: new Date(Math.max(Date.now(), p.ready.getTime())),
        before: p.deadline ?? undefined,
      },
    );
  }
  @Get("parcels/:id/offers") async offers(
    @Req() req: HttpRequest,
    @Param("id") id: string,
  ) {
    const p = await db.parcel.findUniqueOrThrow({ where: { id } });
    only(p.sender === user(req).uid);
    return db.offer.findMany({ where: { parcelId: id } });
  }
  @Post("parcels/:id/offers") async offer(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = z.object({ tripId: z.string().uuid(), fee: money }).parse(body);
    const p = await db.parcel.findUniqueOrThrow({ where: { id } });
    expectState(p.state === "MATCHING");
    const [m] = await this.search(req, p, v.tripId);
    expectState(m, "no_compatible_ride");
    only(m.trip.driver === a.uid || p.sender === a.uid);
    return db.offer.upsert({
      where: { parcelId_tripId: { parcelId: id, tripId: v.tripId } },
      create: {
        ...v,
        parcelId: id,
        driver: m.trip.driver,
        match: { start: m.start, end: m.end },
      },
      update: { fee: v.fee, match: { start: m.start, end: m.end } },
    });
  }
  @Post("parcels/:id/select") async select(
    @Req() req: HttpRequest,
    @Param("id") parcelId: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = z.object({ offerId: id }).parse(body);
    return db.$transaction(async (tx) => {
      await lock(tx, parcelId);
      const p = await tx.parcel.findUniqueOrThrow({ where: { id: parcelId } });
      only(p.sender === a.uid);
      expectState(p.state === "MATCHING");
      const o = await tx.offer.findFirstOrThrow({
        where: { id: v.offerId, parcelId },
      });
      const assignment = await tx.assignment.create({
        data: {
          parcelId,
          offerId: o.id,
          driver: o.driver,
          tripId: o.tripId,
          state: "OFFERED",
        },
      });
      await setState(tx, p, "ASSIGNMENT_PENDING", a.uid);
      await emit(
        tx,
        "parcel.offered",
        p.id,
        { users: [o.driver] },
        req.context.correlation,
      );
      return tx.parcel.update({
        where: { id: parcelId },
        data: {
          state: "ASSIGNMENT_PENDING",
          assignmentId: assignment.id,
          fee: o.fee,
        },
      });
    });
  }
  @Post("parcels/:id/action") async act(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const a = user(req),
      v = z
        .object({
          action: z.enum([
            "accept",
            "cancel",
            "withdraw",
            "dispatch",
            "failed",
            "return",
            "return-transit",
            "returned",
            "dispute",
          ]),
          reason: z.string().max(300).default(""),
        })
        .parse(body);
    return db.$transaction(async (tx) => {
      await lock(tx, id);
      const p = await tx.parcel.findUniqueOrThrow({ where: { id } });
      const assignment = p.assignmentId
        ? await tx.assignment.findUniqueOrThrow({
            where: { id: p.assignmentId },
          })
        : null;
      if (v.action === "accept") {
        only(assignment?.driver === a.uid);
        expectState(
          assignment?.state === "OFFERED" && p.state === "ASSIGNMENT_PENDING",
        );
        await tx.assignment.update({
          where: { id: assignment!.id },
          data: { state: "RESERVING" },
        });
        await emit(
          tx,
          "parcel.assign",
          assignment!.id,
          {},
          req.context.correlation,
        );
        return p;
      }
      if (v.action === "cancel" || v.action === "withdraw") {
        expectState(
          v.action !== "cancel" || !p.orderId,
          "cancel_through_order",
        );
        only(
          v.action === "cancel"
            ? a.uid === p.sender
            : assignment?.driver === a.uid,
        );
        expectState(
          ["REQUESTED", "MATCHING", "ASSIGNMENT_PENDING", "ASSIGNED"].includes(
            p.state,
          ),
        );
        return unassign(
          tx,
          p,
          v.action === "cancel" ? "CANCELLED" : "MATCHING",
          a.uid,
          req.context.correlation,
        );
      }
      const next = {
        dispatch: "IN_TRANSIT",
        failed: "FAILED",
        return: "RETURN_REQUESTED",
        "return-transit": "RETURN_IN_TRANSIT",
        returned: "RETURNED",
        dispute: "DISPUTED",
      }[v.action];
      const allowed = {
        dispatch: ["PICKED_UP"],
        failed: ["PICKED_UP", "IN_TRANSIT"],
        return: ["FAILED"],
        "return-transit": ["RETURN_REQUESTED"],
        returned: ["RETURN_IN_TRANSIT"],
        dispute: ["FAILED", "DELIVERED", "RETURNED"],
      }[v.action];
      only(
        v.action === "dispute" || v.action === "return"
          ? [p.sender, p.receiver, assignment?.driver].includes(a.uid)
          : a.uid === assignment?.driver,
      );
      expectState(allowed.includes(p.state));
      await setState(tx, p, next, a.uid, v.reason);
      await emit(
        tx,
        "parcel." + next.toLowerCase(),
        id,
        {
          users: [p.sender, p.receiver, p.handover, assignment?.driver].filter(
            Boolean,
          ),
        },
        req.context.correlation,
      );
      if (next === "RETURNED" && assignment)
        await emit(
          tx,
          "parcel.release",
          assignment.id,
          { key: assignment.id, completed: true },
          req.context.correlation,
        );
      return tx.parcel.update({ where: { id }, data: { state: next } });
    });
  }
  @Get("internal/cancellation/:orderId") async cancellable(
    @Req() req: HttpRequest,
    @Param("orderId") orderId: string,
  ) {
    internal(req, "order");
    const p = await db.parcel.findUnique({ where: { orderId } });
    expectState(
      !p ||
        [
          "REQUESTED",
          "MATCHING",
          "ASSIGNMENT_PENDING",
          "ASSIGNED",
          "CANCELLED",
        ].includes(p.state),
      "already_collected",
    );
    return { allowed: true };
  }
  @Post("internal/cancel-order") async cancel(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "order");
    const { orderId } = z.object({ orderId: id }).parse(body);
    await db.$transaction((tx) =>
      cancelOrder(tx, orderId, user(req).uid, req.context.correlation),
    );
    return { ok: true };
  }
  @Get("parcels/:id/code/:purpose") async code(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Param("purpose") purpose: string,
  ) {
    return this.holder(req, id, purpose, false);
  }
  @Post("parcels/:id/regenerate/:purpose") async regen(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Param("purpose") purpose: string,
  ) {
    return this.holder(req, id, purpose, true);
  }
  private async holder(
    req: HttpRequest,
    id: string,
    purpose: string,
    refresh: boolean,
  ) {
    z.enum(["pickup", "delivery"]).parse(purpose);
    const a = user(req);
    return db.$transaction(async (tx) => {
      await lock(tx, id);
      const p = await tx.parcel.findUniqueOrThrow({ where: { id } });
      expectState(p.assignmentId);
      const assign = await tx.assignment.findUniqueOrThrow({
        where: { id: p.assignmentId },
      });
      only(a.uid === (purpose === "pickup" ? assign.driver : p.receiver));
      expectState(
        purpose === "pickup"
          ? p.state === "ASSIGNED"
          : ["PICKED_UP", "IN_TRANSIT"].includes(p.state),
      );
      const where = {
        assignmentId_purpose: { assignmentId: assign.id, purpose },
      };
      let c = await tx.code.findUniqueOrThrow({ where });
      if (refresh) {
        const other = purpose === "pickup" ? "delivery" : "pickup";
        const o = await tx.code.findUniqueOrThrow({
          where: {
            assignmentId_purpose: { assignmentId: assign.id, purpose: other },
          },
        });
        const fresh = issue(
          settings("CODE_SECRET"),
          assign.id,
          purpose,
          open(settings("CODE_SECRET"), assign.id, other, o.encrypted),
          open(settings("CODE_SECRET"), assign.id, purpose, c.encrypted),
        );
        c = await tx.code.update({
          where,
          data: {
            digest: fresh.digest,
            encrypted: fresh.encrypted,
            attempts: 0,
            used: false,
            expires: new Date(Date.now() + 3600000),
          },
        });
      }
      expectState(
        !c.used && c.attempts < 5 && c.expires > new Date(),
        "code_unavailable",
      );
      return {
        code: open(settings("CODE_SECRET"), assign.id, purpose, c.encrypted),
        expires: c.expires,
      };
    });
  }
  @Post("parcels/:id/verify/:purpose") async verify(
    @Req() req: HttpRequest,
    @Param("id") id: string,
    @Param("purpose") purpose: string,
    @Body() body: unknown,
  ) {
    z.enum(["pickup", "delivery"]).parse(purpose);
    const a = user(req),
      v = z.object({ code: z.string().regex(/^\d{6}$/) }).parse(body);
    const result = await db.$transaction(async (tx) => {
      await lock(tx, id);
      const p = await tx.parcel.findUniqueOrThrow({ where: { id } });
      expectState(p.assignmentId);
      const assignment = await tx.assignment.findUniqueOrThrow({
        where: { id: p.assignmentId },
      });
      only(
        purpose === "pickup"
          ? a.uid === p.handover
          : a.uid === assignment.driver,
      );
      expectState(
        purpose === "pickup"
          ? p.state === "ASSIGNED"
          : ["PICKED_UP", "IN_TRANSIT"].includes(p.state),
      );
      const c = await tx.code.findUniqueOrThrow({
        where: {
          assignmentId_purpose: { assignmentId: assignment.id, purpose },
        },
      });
      expectState(
        !c.used && c.attempts < 5 && c.expires > new Date(),
        "code_unavailable",
      );
      if (
        !valid(
          settings("CODE_SECRET"),
          assignment.id,
          purpose,
          v.code,
          c.digest,
        )
      ) {
        await tx.code.update({
          where: { id: c.id },
          data: { attempts: { increment: 1 } },
        });
        return null;
      }
      if (purpose === "pickup")
        await call(
          "delivery",
          "ride",
          "POST",
          "/internal/pickup",
          req.context,
          { key: assignment.id },
        );
      await tx.code.update({ where: { id: c.id }, data: { used: true } });
      const next = purpose === "pickup" ? "PICKED_UP" : "DELIVERED";
      await setState(tx, p, next, a.uid);
      await emit(
        tx,
        "parcel." + next.toLowerCase(),
        id,
        {
          orderId: p.orderId,
          users: [p.sender, p.receiver, p.handover, assignment.driver],
        },
        req.context.correlation,
      );
      if (next === "DELIVERED")
        await emit(
          tx,
          "parcel.release",
          assignment.id,
          { key: assignment.id, completed: true },
          req.context.correlation,
        );
      return tx.parcel.update({ where: { id }, data: { state: next } });
    });
    if (!result) throw new BadRequestException("invalid_code");
    return result;
  }
}
