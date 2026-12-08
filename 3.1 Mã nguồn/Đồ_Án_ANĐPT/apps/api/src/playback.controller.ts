import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { db } from '../../../packages/database/client';
import {
  entitlementActive,
  opaque,
  signMedia,
  verifyMedia,
  unseal,
} from '../../../packages/config/security';
import { getObject } from '../../../packages/config/storage';
import { authenticate, AuthRequest, parse, serial } from './context';
import { securityEvent } from './security-events';
export async function checkPlayback(id: string, userId: string) {
  const p = await db.playbackSession.findUnique({
    where: { id },
    include: {
      user: true,
      loginSession: { include: { device: true } },
      fingerprint: true,
      episode: { include: { movie: true, asset: { include: { key: true } } } },
    },
  });
  if (
    !p ||
    p.userId !== userId ||
    p.revokedAt ||
    p.expiresAt <= new Date() ||
    p.lastSeenAt < new Date(Date.now() - 90000) ||
    p.user.blocked ||
    (p.loginSessionId &&
      (!p.loginSession ||
        p.loginSession.revokedAt ||
        p.loginSession.expiresAt <= new Date() ||
        p.loginSession.device?.revokedAt)) ||
    (p.fingerprintId &&
      (!p.fingerprint ||
        p.fingerprint.status !== 'READY' ||
        p.fingerprint.revokedAt ||
        p.fingerprint.userId !== userId ||
        p.fingerprint.episodeId !== p.episodeId)) ||
    !p.episode.asset ||
    (p.episode.asset.drmEnabled && !p.episode.asset.key) ||
    p.episode.asset.status !== 'READY'
  )
    throw new ForbiddenException('Phiên xem không hợp lệ hoặc đã hết hạn.');
  if (p.preview) {
    if (p.user.roleName !== 'ADMIN') throw new ForbiddenException();
  } else {
    if (
      !p.episode.published ||
      !p.episode.movie.published ||
      p.episode.movie.deletedAt ||
      !entitlementActive(
        await db.entitlement.findUnique({
          where: { userId_movieId: { userId, movieId: p.episode.movieId } },
        }),
      )
    )
      throw new ForbiddenException('Quyền xem đã hết hạn hoặc bị thu hồi.');
  }
  return p;
}
function mediaAccess(id: string) {
  const expiresAt = Date.now() + Number(process.env.MEDIA_TTL_SECONDS || 300) * 1000;
  return { mediaToken: signMedia(id, expiresAt), mediaExpiresAt: expiresAt };
}
@Controller()
export class PlaybackController {
  @Post('playback') async create(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const { episodeId, preview } = parse(
      z.object({ episodeId: z.string().uuid(), preview: z.boolean().default(false) }),
      body,
    );
    if (preview) await authenticate(req, true);
    if (req.labEpisodeId && (preview || episodeId !== req.labEpisodeId))
      throw new ForbiddenException('Phiên thử nghiệm chỉ được xem tập đã chọn.');
    const result = await serial(async (tx) => {
      const e = await tx.episode.findUnique({
        where: { id: episodeId },
        include: { movie: true, asset: { include: { key: true } } },
      });
      if (!e || e.asset?.status !== 'READY' || (e.asset.drmEnabled && !e.asset.key))
        throw new BadRequestException('Video chưa sẵn sàng.');
      if (
        !preview &&
        (!e.published ||
          !e.movie.published ||
          e.movie.deletedAt ||
          !entitlementActive(
            await tx.entitlement.findUnique({
              where: { userId_movieId: { userId: req.account!.id, movieId: e.movieId } },
            }),
          ))
      )
        throw new ForbiddenException('Bạn chưa có quyền xem bộ phim này.');
      const now = new Date();
      const policy = await tx.securityPolicy.findUnique({ where: { id: 'default' } });
      const active = await tx.playbackSession.count({
        where: {
          userId: req.account!.id,
          revokedAt: null,
          expiresAt: { gt: now },
          lastSeenAt: { gt: new Date(Date.now() - 90000) },
        },
      });
      if (active >= (policy?.maxPlaybackSessions || Number(process.env.MAX_PLAYBACK_SESSIONS || 2)))
        throw new ForbiddenException('Đã đạt giới hạn phiên xem đồng thời. Hãy đóng phiên khác.');
      const fingerprint =
        !preview && e.asset.drmEnabled
          ? await tx.fingerprintRecord.findUnique({
              where: { userId_episodeId: { userId: req.account!.id, episodeId } },
            })
          : null;
      const playback = await tx.playbackSession.create({
        data: {
          userId: req.account!.id,
          episodeId,
          loginSessionId: req.loginSession!.id,
          fingerprintId:
            fingerprint?.status === 'READY' && !fingerprint.revokedAt ? fingerprint.id : null,
          preview,
          watermark: 'CN-' + opaque(6).toUpperCase(),
          expiresAt: new Date(Date.now() + 4 * 3600000),
        },
      });
      return {
        ...playback,
        drmEnabled: e.asset.drmEnabled,
        demo: e.movie.demo,
        watermarkOpacity: policy?.watermarkOpacity || 0.5,
      };
    });
    return {
      ...result,
      ...mediaAccess(result.id),
      manifest: `/api/v1/media/${result.id}/manifest.mpd`,
      license: result.drmEnabled ? '/api/v1/drm/clearkey/license' : null,
    };
  }
  @Post('playback/:id/heartbeat') async heartbeat(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req);
    const p = await checkPlayback(id, req.account!.id);
    const { position, duration } = parse(
      z.object({
        position: z.number().finite().min(0).max(86400),
        duration: z.number().finite().min(0).max(86400),
      }),
      body,
    );
    await db.playbackSession.update({ where: { id }, data: { lastSeenAt: new Date() } });
    if (!p.preview)
      await db.watchHistory.upsert({
        where: { userId_episodeId: { userId: req.account!.id, episodeId: p.episodeId } },
        create: { userId: req.account!.id, episodeId: p.episodeId, position, duration },
        update: { position, duration },
      });
    return mediaAccess(id);
  }
  @Post('playback/:id/close') async close(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req);
    await db.playbackSession.updateMany({
      where: { id, userId: req.account!.id },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
  @Get('media/:session/:file') async media(
    @Req() req: AuthRequest,
    @Res() res: Response,
    @Param('session') session: string,
    @Param('file') file: string,
    @Query('token') token: string,
  ) {
    await authenticate(req);
    if (!verifyMedia((req.headers['x-media-token'] as string) || token || '', session))
      throw new ForbiddenException('Quyền truy cập media đã hết hạn.');
    const p = await checkPlayback(session, req.account!.id);
    if (!/^(manifest\.mpd|[a-z0-9_-]+\.(mp4|m4s))$/.test(file))
      throw new BadRequestException('Tên tài nguyên không hợp lệ.');
    const data = await getObject(
      `${p.fingerprint?.mediaPrefix || p.episode.asset!.mediaPrefix}/${file}`,
    );
    res.set({
      'Cache-Control': 'private, no-store',
      'Content-Type': file.endsWith('.mpd')
        ? 'application/dash+xml'
        : file.startsWith('audio')
          ? 'audio/mp4'
          : 'video/mp4',
      'Accept-Ranges': 'bytes',
    });
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (!m) {
        res.status(416).end();
        return;
      }
      const start = Number(m[1]),
        end = m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1;
      if (start > end || start >= data.length) {
        res.status(416).set('Content-Range', `bytes */${data.length}`).end();
        return;
      }
      res
        .status(206)
        .set('Content-Range', `bytes ${start}-${end}/${data.length}`)
        .send(data.subarray(start, end + 1));
    } else res.send(data);
  }
  @Post('drm/clearkey/license') async license(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ) {
    res.set({ 'Cache-Control': 'no-store, private', Pragma: 'no-cache' });
    try {
      await authenticate(req);
      const playbackId = parse(z.string().uuid(), req.headers['x-playback-session']);
      const p = await checkPlayback(playbackId, req.account!.id);
      if (req.labEpisodeId) {
        const policy = await db.auditLog.findFirst({
          where: {
            targetId: req.loginSession!.id,
            action: { in: ['DRM_LAB_DENY_LICENSE', 'DRM_LAB_ALLOW_LICENSE'] },
          },
          orderBy: { createdAt: 'desc' },
        });
        if (policy?.action === 'DRM_LAB_DENY_LICENSE')
          throw new ForbiddenException('Phép thử: máy chủ từ chối license dù đã có quyền xem.');
      }
      if (!p.episode.asset!.drmEnabled) throw new ForbiddenException('Video không sử dụng DRM.');
      const { kids } = parse(
        z.object({
          kids: z
            .array(z.string().regex(/^[A-Za-z0-9_-]{22}$/))
            .min(1)
            .max(4),
          type: z.literal('temporary').optional(),
        }),
        body,
      );
      const key = p.fingerprint || p.episode.asset!.key!;
      if (!key.kid || !key.encryptedKey) throw new ForbiddenException('Khóa chưa sẵn sàng.');
      const kid = Buffer.from(key.kid, 'hex').toString('base64url');
      if (kids.some((k) => k !== kid))
        throw new ForbiddenException('KID không thuộc tập phim của phiên xem.');
      await db.licenseLog.create({
        data: { playbackId, userId: req.account!.id, success: true, reason: 'AUTHORIZED' },
      });
      return {
        keys: [
          {
            kty: 'oct',
            kid,
            k: Buffer.from(unseal(key.encryptedKey), 'hex').toString('base64url'),
          },
        ],
        type: 'temporary',
      };
    } catch (error) {
      await securityEvent(
        'LICENSE_DENIED',
        'MEDIUM',
        'License bị từ chối; không lưu KID/key hoặc nội dung yêu cầu.',
        req,
      ).catch(() => {});
      await db.licenseLog
        .create({ data: { userId: req.account?.id, success: false, reason: 'DENIED' } })
        .catch(() => {});
      throw error;
    }
  }
}
