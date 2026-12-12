import { ForbiddenException } from "@nestjs/common";
import {
  Controller as Nest,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Req,
  UnauthorizedException,
  HttpException,
} from "@nestjs/common";
import { z } from "zod";
import * as argon from "argon2";
import { Redis } from "ioredis";
import { createHash, randomBytes } from "node:crypto";
import { db, lock } from "../../../packages/runtime/db";
import {
  user,
  internal,
  only,
  firebase,
  settings,
  type HttpRequest,
} from "../../../packages/runtime/auth";
import {
  text,
  phone,
  password,
  expectState,
} from "../../../packages/runtime/validation";
const redis = new Redis(settings("REDIS_URL"), { lazyConnect: true });
const dummy = argon.hash(randomBytes(32), { type: argon.argon2id });
function fresh(req: HttpRequest) {
  const a = user(req);
  only(
    a.provider === "phone" &&
      a.phone &&
      a.authTime &&
      Date.now() / 1000 - a.authTime < 300,
  );
  return a;
}
@Nest()
export class Controller {
  @Get("internal/metrics") async metrics(@Req() req: HttpRequest) {
    if (req.context.source !== "trust-safety" || !req.context.actor?.admin)
      throw new ForbiddenException();
    return { accounts: await db.profile.count() };
  }

  @Post("internal/drivers") async drivers(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    internal(req, "ride");
    const ids = z.array(text).max(200).parse(body);
    return db.profile.findMany({
      where: { uid: { in: ids }, active: true },
      select: { uid: true, name: true },
    });
  }
  @Get("internal/contact/:uid") async contact(@Req() req: HttpRequest) {
    internal(req, "ride", "delivery");
    return db.profile.findFirstOrThrow({
      where: { uid: String(req.params.uid), active: true },
      select: { phone: true, name: true },
    });
  }
  @Post("register") async register(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    const a = fresh(req),
      v = z
        .object({
          name: text,
          village: text,
          language: z.enum(["hi", "en"]),
          password,
        })
        .parse(body);
    const hash = await argon.hash(v.password, { type: argon.argon2id });
    return db.$transaction(async (tx) => {
      await tx.credential.create({
        data: { uid: a.uid, hash, lastResetAt: a.authTime },
      });
      return tx.profile.create({
        data: {
          uid: a.uid,
          phone: phone.parse(a.phone),
          name: v.name,
          village: v.village,
          language: v.language,
        },
      });
    });
  }
  @Get("internal/status") async status(@Req() req: HttpRequest) {
    internal(req, "api-gateway");
    return (
      (await db.profile.findUnique({
        where: { uid: user(req).uid },
        select: { active: true },
      })) ?? { active: false }
    );
  }
  @Get("profile") async profile(@Req() req: HttpRequest) {
    const a = user(req);
    const p = await db.profile.findUniqueOrThrow({ where: { uid: a.uid } });
    only(p.active);
    return { ...p, admin: a.admin };
  }
  @Patch("profile") async update(
    @Req() req: HttpRequest,
    @Body() body: unknown,
  ) {
    const a = user(req);
    return db.profile.update({
      where: { uid: a.uid, active: true },
      data: z
        .object({
          name: text.optional(),
          village: text.optional(),
          language: z.enum(["hi", "en"]).optional(),
        })
        .parse(body),
    });
  }
  @Post("login") async login(@Body() body: unknown) {
    const v = z.object({ phone, password: z.string().max(128) }).parse(body);
    const key =
      "sevak:login:" + createHash("sha256").update(v.phone).digest("hex");
    const attempts = Number(
      await redis.eval(
        "local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],300) end;return n",
        1,
        key,
      ),
    );
    if (attempts > 8) throw new HttpException("try_later", 429);
    const profile = await db.profile.findUnique({ where: { phone: v.phone } });
    const cred =
      profile &&
      (await db.credential.findUnique({ where: { uid: profile.uid } }));
    const valid = await argon.verify(cred?.hash ?? (await dummy), v.password);
    if (!valid || !profile?.active)
      throw new UnauthorizedException("invalid_credentials");
    const token = await firebase().createCustomToken(profile.uid);
    await redis.del(key);
    return { token };
  }
  @Post("reset") async reset(@Req() req: HttpRequest, @Body() body: unknown) {
    const a = fresh(req),
      v = z.object({ password }).parse(body);
    const hash = await argon.hash(v.password, { type: argon.argon2id });
    await db.$transaction(
      async (tx) => {
        await lock(tx, a.uid);
        const p = await tx.profile.findUniqueOrThrow({ where: { uid: a.uid } });
        only(p.active && p.phone === a.phone);
        const changed = await tx.credential.updateMany({
          where: { uid: a.uid, lastResetAt: { lt: a.authTime! } },
          data: { hash, lastResetAt: a.authTime },
        });
        expectState(changed.count === 1, "otp_already_used");
        await firebase().revokeRefreshTokens(a.uid);
      },
      { timeout: 15000 },
    );
    return { ok: true };
  }
  @Delete("profile") async remove(@Req() req: HttpRequest) {
    const a = fresh(req);
    await firebase().updateUser(a.uid, { disabled: true });
    await db.$transaction([
      db.credential.deleteMany({ where: { uid: a.uid } }),
      db.profile.update({
        where: { uid: a.uid },
        data: {
          active: false,
          name: "Deleted",
          village: "",
          phone: "deleted-" + a.uid,
        },
      }),
    ]);
    return { ok: true };
  }
}
