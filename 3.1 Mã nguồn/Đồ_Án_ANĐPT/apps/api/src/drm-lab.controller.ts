import { BadRequestException, Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '../../../packages/database/client';
import { hash, opaque } from '../../../packages/config/security';
import { getObject } from '../../../packages/config/storage';
import { authenticate, AuthRequest, parse, serial } from './context';
import { grant } from './access.controller';

@Controller('admin/drm')
export class DrmLabController {
  @Get('dossier/:episodeId') async dossier(
    @Req() req: AuthRequest,
    @Param('episodeId') id: string,
  ) {
    await authenticate(req, true);
    const asset = await db.videoAsset.findUnique({
      where: { episodeId: parse(z.string().uuid(), id) },
      include: {
        key: true,
        episode: { include: { movie: true } },
        jobs: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!asset || asset.episode.movie.deletedAt)
      throw new BadRequestException('Không tìm thấy video.');
    let manifest: {
      contentProtection: boolean;
      kid: string | null;
      representations: string[];
    } | null = null;
    const files: { name: string; bytes: number; sha256: string }[] = [];
    if (asset.status === 'READY' && asset.mediaPrefix) {
      for (const name of ['manifest.mpd', 'v480_init.mp4', 'v480_1.m4s']) {
        const bytes = await getObject(asset.mediaPrefix + '/' + name);
        files.push({
          name,
          bytes: bytes.length,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        });
      }
      const xml = (await getObject(asset.mediaPrefix + '/manifest.mpd')).toString('utf8');
      // Whitelist extracted public fields; never return arbitrary manifest or storage paths.
      manifest = {
        contentProtection: xml.includes('ContentProtection'),
        kid: xml.match(/default_KID="([a-fA-F0-9-]+)"/)?.[1] || null,
        representations: [...xml.matchAll(/<Representation\b[^>]*\bid="([a-zA-Z0-9_-]+)"/g)]
          .map((m) => m[1])
          .slice(0, 20),
      };
    }
    return {
      episodeId: id,
      title: asset.episode.movie.title + ' · ' + asset.episode.title,
      source: { name: 'source.mp4', bytes: String(asset.bytes), duration: asset.duration },
      status: asset.status,
      drmEnabled: asset.drmEnabled,
      kid: asset.key?.kid || null,
      published: asset.episode.published && asset.episode.movie.published,
      job: asset.jobs[0]
        ? {
            status: asset.jobs[0].status,
            progress: asset.jobs[0].progress,
            updatedAt: asset.jobs[0].updatedAt,
          }
        : null,
      files,
      manifest,
    };
  }

  @Post('lab') async create(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { episodeId } = parse(z.object({ episodeId: z.string().uuid() }), body);
    const episode = await db.episode.findUnique({
      where: { id: episodeId },
      include: { movie: true, asset: true },
    });
    if (
      !episode?.published ||
      !episode.movie.published ||
      episode.movie.deletedAt ||
      episode.asset?.status !== 'READY' ||
      !episode.asset.drmEnabled
    )
      throw new BadRequestException(
        'Cần tập phim DRM đã phát hành và xử lý xong để thử quyền USER.',
      );
    const token = opaque(32),
      csrf = opaque(24);
    const passwordHash = await bcrypt.hash(opaque(32), 12);
    const expiresAt = new Date(Date.now() + 20 * 60000);
    const session = await serial(async (tx) => {
      const previous = await tx.auditLog.findMany({
        where: { actorId: req.account!.id, action: 'DRM_LAB_CREATED' },
        select: { targetId: true },
      });
      const email = `drm-lab-${req.account!.id}@example.test`;
      const existing = await tx.user.findUnique({ where: { email } });
      if (
        existing &&
        !(await tx.userSession.findFirst({
          where: {
            userId: existing.id,
            id: { in: previous.flatMap((x) => (x.targetId ? [x.targetId] : [])) },
          },
        }))
      )
        throw new BadRequestException(
          'Địa chỉ phiên thử trùng tài khoản có sẵn. Không sử dụng tài khoản này.',
        );
      await tx.userSession.updateMany({
        where: {
          id: { in: previous.flatMap((x) => (x.targetId ? [x.targetId] : [])) },
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
      const user = await tx.user.upsert({
        where: { email },
        update: {},
        create: {
          email,
          name: 'Thử nghiệm DRM · USER',
          passwordHash,
        },
      });
      if (user.roleName !== 'USER' || user.blocked || user.totpSecret)
        throw new BadRequestException('Tài khoản thử nghiệm đã bị thay đổi; cần kiểm tra lại.');
      await tx.entitlement.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      });
      await tx.playbackSession.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      });
      // Synthetic account has no enrolled TOTP. Session is explicitly provisioned by admin, never an admin preview.
      const created = await tx.userSession.create({
        data: { userId: user.id, tokenHash: hash(token), csrf, mfaVerified: true, expiresAt },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.account!.id,
          action: 'DRM_LAB_CREATED',
          targetId: created.id,
          detail: episodeId,
        },
      });
      return created;
    });
    return { id: session.id, token, labCsrf: csrf, expiresAt, episodeId };
  }

  @Post('lab/:id') async action(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { action } = parse(
      z.object({ action: z.enum(['grant', 'revoke', 'deny-license', 'allow-license', 'close']) }),
      body,
    );
    const marker = await db.auditLog.findFirst({
      where: {
        actorId: req.account!.id,
        targetId: parse(z.string().uuid(), id),
        action: 'DRM_LAB_CREATED',
      },
    });
    const session = await db.userSession.findUnique({ where: { id } });
    if (!marker?.detail || !session || session.revokedAt || session.expiresAt <= new Date())
      throw new BadRequestException('Phiên thử đã hết hạn hoặc không thuộc Admin này.');
    const episode = await db.episode.findUniqueOrThrow({ where: { id: marker.detail } });
    await serial(async (tx) => {
      if (action === 'grant')
        await grant(tx, session.userId, episode.movieId, 1, 'DRM_LAB', id, req.account!.id);
      if (action === 'revoke' || action === 'close') {
        await tx.entitlement.updateMany({
          where: { userId: session.userId },
          data: { revokedAt: new Date() },
        });
        await tx.playbackSession.updateMany({
          where: { userId: session.userId },
          data: { revokedAt: new Date() },
        });
      }
      if (action === 'close')
        await tx.userSession.update({ where: { id }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({
        data: {
          actorId: req.account!.id,
          targetId: id,
          action: 'DRM_LAB_' + action.toUpperCase().replace('-', '_'),
        },
      });
    });
    return { action, executedAt: new Date().toISOString() };
  }
}
