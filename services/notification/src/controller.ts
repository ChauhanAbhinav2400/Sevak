import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Req,
  Param,
  Body,
} from "@nestjs/common";
import { z } from "zod";
import { db } from "../../../packages/runtime/db";
import { user, type HttpRequest } from "../../../packages/runtime/auth";
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return { notifications: await db.notice.count() };
  }

  @Get("inbox") async inbox(@Req() r: HttpRequest) {
    const uid = user(r).uid;
    const [items, unread] = await Promise.all([
      db.notice.findMany({
        where: { uid },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.notice.count({ where: { uid, read: false } }),
    ]);
    return { items, unread };
  }
  @Post("inbox/:id/read") read(@Req() r: HttpRequest, @Param("id") id: string) {
    return db.notice.update({
      where: { id, uid: user(r).uid },
      data: { read: true },
    });
  }
  @Post("devices") device(@Req() r: HttpRequest, @Body() body: unknown) {
    const uid = user(r).uid,
      v = z
        .object({
          token: z.string().min(16).max(4000),
          language: z.enum(["hi", "en"]),
          enabled: z.boolean(),
        })
        .parse(body);
    return db.device.upsert({
      where: { token: v.token },
      create: { ...v, uid },
      update: { ...v, uid },
      select: { enabled: true },
    });
  }
}
