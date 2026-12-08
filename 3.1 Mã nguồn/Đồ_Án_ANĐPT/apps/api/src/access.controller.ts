import { BadRequestException, Body, Controller, Get, Post, Req } from '@nestjs/common';
import { z } from 'zod';
import { db } from '../../../packages/database/client';
import { hash, entitlementActive } from '../../../packages/config/security';
import { authenticate, AuthRequest, parse, serial } from './context';
export async function grant(
  tx: any,
  userId: string,
  movieId: string,
  days: number | null,
  sourceType: string,
  sourceId: string,
  grantedBy?: string,
) {
  const old = await tx.entitlement.findUnique({ where: { userId_movieId: { userId, movieId } } });
  const expiry =
    days === null || (entitlementActive(old) && old.expiresAt === null)
      ? null
      : new Date(
          Math.max(Date.now(), entitlementActive(old) ? (old.expiresAt?.getTime() ?? 0) : 0) +
            days * 86400000,
        );
  return tx.entitlement.upsert({
    where: { userId_movieId: { userId, movieId } },
    create: { userId, movieId, sourceType, sourceId, grantedBy, expiresAt: expiry },
    update: {
      sourceType,
      sourceId,
      grantedBy,
      startsAt: new Date(),
      expiresAt: expiry,
      revokedAt: null,
      grantedAt: new Date(),
    },
  });
}
@Controller()
export class AccessController {
  @Get('access-requests') async list(@Req() req: AuthRequest) {
    await authenticate(req);
    return db.accessRequest.findMany({
      where: { userId: req.account!.id },
      include: { movie: { select: { id: true, title: true, poster: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  @Post('access-requests') async request(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const { movieId } = parse(z.object({ movieId: z.string().uuid() }), body);
    const userId = req.account!.id;
    return serial(async (tx) => {
      const movie = await tx.movie.findFirst({
        where: { id: movieId, published: true, deletedAt: null },
      });
      if (!movie) throw new BadRequestException('Phim chưa phát hành.');
      if (
        entitlementActive(
          await tx.entitlement.findUnique({ where: { userId_movieId: { userId, movieId } } }),
        )
      )
        throw new BadRequestException('Bạn đã có quyền xem.');
      if (await tx.accessRequest.findFirst({ where: { userId, movieId, status: 'PENDING' } }))
        throw new BadRequestException('Yêu cầu này đang chờ duyệt.');
      const result = await tx.accessRequest.create({ data: { userId, movieId } });
      await tx.auditLog.create({
        data: { actorId: userId, action: 'ACCESS_REQUEST', targetId: result.id },
      });
      return result;
    });
  }
  @Post('activation-codes/redeem') async redeem(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const { code, movieId } = parse(
      z.object({ code: z.string().trim().min(10).max(160), movieId: z.string().uuid().optional() }),
      body,
    );
    const userId = req.account!.id;
    return serial(async (tx) => {
      const activation = await tx.activationCode.findUnique({
        where: { codeHash: hash(code) },
        include: { movie: true },
      });
      if (
        !activation ||
        (movieId && activation.movieId !== movieId) ||
        activation.disabledAt ||
        (activation.expiresAt !== null && activation.expiresAt <= new Date()) ||
        activation.uses >= activation.maxUses ||
        (activation.targetUserId && activation.targetUserId !== userId) ||
        !activation.movie.published ||
        activation.movie.deletedAt
      )
        throw new BadRequestException('Mã không hợp lệ, hết hạn hoặc hết lượt sử dụng.');
      if (
        await tx.codeRedemption.findUnique({
          where: { codeId_userId: { codeId: activation.id, userId } },
        })
      )
        throw new BadRequestException('Bạn đã sử dụng mã này.');
      const claimed = await tx.activationCode.updateMany({
        where: { id: activation.id, uses: activation.uses, disabledAt: null },
        data: { uses: { increment: 1 } },
      });
      if (!claimed.count) throw new BadRequestException('Mã đã được sử dụng.');
      await tx.codeRedemption.create({ data: { userId, codeId: activation.id } });
      const right = await grant(
        tx,
        userId,
        activation.movieId,
        activation.entitlementDays,
        'CODE',
        activation.id,
      );
      await tx.accessRequest.updateMany({
        where: { userId, movieId: activation.movieId, status: 'PENDING' },
        data: { status: 'APPROVED', reason: 'Mở khóa bằng mã kích hoạt', reviewedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId,
          title: 'Mở khóa thành công',
          message: `Bạn đã có quyền xem ${activation.movie.title}.`,
        },
      });
      await tx.auditLog.create({
        data: { actorId: userId, action: 'CODE_REDEEMED', targetId: activation.id },
      });
      return right;
    });
  }
}
