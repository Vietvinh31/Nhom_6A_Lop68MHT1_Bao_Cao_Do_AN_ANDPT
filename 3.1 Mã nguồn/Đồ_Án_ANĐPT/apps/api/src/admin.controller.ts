import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseInterceptors,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'node:fs';
import { unlink, open } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import QRCode from 'qrcode';
import { Queue } from 'bullmq';
import { db } from '../../../packages/database/client';
import { hash, opaque } from '../../../packages/config/security';
import { importObject } from '../../../packages/config/storage';
import { authenticate, AuthRequest, parse, serial, daysSchema, safeUser, audit } from './context';
import { grant } from './access.controller';
import { proveDrm } from './drm-proof';
mkdirSync('.runtime/uploads', { recursive: true });
const image = z
  .string()
  .max(1500)
  .refine(
    (s) =>
      s.startsWith('/art/') ||
      /^https:\/\//.test(s) ||
      /^\/api\/v1\/artwork\/[a-f0-9-]{36}\.webp$/.test(s),
    'Ảnh phải là /art/... hoặc URL HTTPS',
  );
const movieSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .max(160),
  description: z.string().min(10).max(5000),
  originalTitle: z.string().max(160).default(''),
  year: z.coerce.number().int().min(1900).max(2100),
  country: z.string().max(100).default('Việt Nam'),
  cast: z.string().max(1000).default(''),
  kind: z.enum(['MOVIE', 'SERIES']).default('MOVIE'),
  poster: image,
  backdrop: image,
  trailer: z.url().startsWith('https://').nullable().optional(),
  drmEnabled: z.boolean().optional(),
  featured: z.boolean().default(false),
  genres: z.array(z.string().min(1).max(60)).max(10).default([]),
});
let queue: Queue | undefined;
export async function enqueue(jobId: string) {
  if (process.env.QUEUE_DRIVER === 'redis') {
    if (!queue) {
      queue = new Queue('video', {
        connection: {
          host: process.env.REDIS_HOST || 'redis',
          port: Number(process.env.REDIS_PORT || 6379),
          password: process.env.REDIS_PASSWORD || undefined,
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
        },
      });
      queue.on('error', () => {});
    }
    const job = await db.videoProcessingJob.findUniqueOrThrow({ where: { id: jobId } });
    try {
      await queue.add(
        'process',
        { jobId },
        { jobId: jobId + '-' + job.attempts, removeOnComplete: 100, removeOnFail: 100 },
      );
    } catch {
      console.warn('Queue unavailable; persisted job awaits worker reconciliation.');
    }
  }
}
@Controller('admin')
export class AdminController {
  @Get('dashboard') async dashboard(@Req() req: AuthRequest) {
    await authenticate(req, true);
    const now = new Date();
    const [
      users,
      movies,
      episodes,
      encrypted,
      pending,
      entitlements,
      playbacks,
      licenses,
      denied,
      assets,
      jobs,
      auditLogs,
      requests,
      usersWithAccess,
      usersPending,
    ] = await Promise.all([
      db.user.count({ where: { roleName: 'USER' } }),
      db.movie.count({ where: { deletedAt: null } }),
      db.episode.count(),
      db.videoAsset.count({ where: { status: 'READY' } }),
      db.accessRequest.count({ where: { status: 'PENDING' } }),
      db.entitlement.count({
        where: {
          revokedAt: null,
          startsAt: { lte: now },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
      }),
      db.playbackSession.findMany({
        where: { createdAt: { gte: new Date(Date.now() - 7 * 86400000) } },
        select: { createdAt: true },
      }),
      db.licenseLog.count({ where: { success: true } }),
      db.licenseLog.count({ where: { success: false } }),
      db.videoAsset.aggregate({ _sum: { bytes: true } }),
      db.videoProcessingJob.findMany({
        include: { asset: { include: { episode: { include: { movie: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 3,
      }),
      db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 6 }),
      db.accessRequest.findMany({
        where: { status: 'PENDING' },
        include: {
          user: { select: { name: true, email: true } },
          movie: { select: { title: true, poster: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
      db.user.count({
        where: {
          roleName: 'USER',
          entitlements: {
            some: {
              revokedAt: null,
              startsAt: { lte: now },
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          },
        },
      }),
      db.user.count({
        where: {
          roleName: 'USER',
          entitlements: {
            none: {
              revokedAt: null,
              startsAt: { lte: now },
              OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
            },
          },
          requests: { some: { status: 'PENDING' } },
        },
      }),
    ]);
    const views = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10);
      return {
        date,
        count: playbacks.filter((p) => p.createdAt.toISOString().startsWith(date)).length,
      };
    });
    return {
      users,
      movies,
      episodes,
      encrypted,
      pending,
      entitlements,
      playbacks: playbacks.length,
      licenses,
      denied,
      bytes: Number(assets._sum.bytes || 0),
      views,
      jobs,
      auditLogs,
      requests,
      usersWithAccess,
      usersPending,
    };
  }
  @Get('movies') async movies(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return db.movie.findMany({
      where: { deletedAt: null },
      include: {
        genres: { include: { genre: true } },
        seasons: true,
        episodes: {
          include: {
            asset: {
              select: {
                id: true,
                status: true,
                duration: true,
                drmEnabled: true,
                verifiedAt: true,
                previewDuration: true,
                previewCreatedAt: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
  @Post('movies') async create(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { genres, ...data } = parse(movieSchema, body);
    const m = await db.movie.create({
      data: {
        ...data,
        genres: {
          create: genres.map((name) => ({
            genre: { connectOrCreate: { where: { name }, create: { name } } },
          })),
        },
        seasons: { create: { number: 1, title: 'Mùa 1' } },
      },
    });
    await audit(req.account!.id, 'MOVIE_CREATED', m.id);
    return m;
  }
  @Post('movies/:id') async edit(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { genres, ...data } = parse(movieSchema, body);
    return serial(async (tx) => {
      const current = await tx.movie.findUniqueOrThrow({
        where: { id },
        include: { episodes: { include: { asset: true } } },
      });
      if (
        data.drmEnabled !== undefined &&
        data.drmEnabled !== current.drmEnabled &&
        current.episodes.some((e) => e.asset)
      )
        throw new BadRequestException(
          'Không thể đổi chế độ DRM sau khi đã tải video. Hãy tạo phim mới cho chế độ khác.',
        );
      await tx.movieGenre.deleteMany({ where: { movieId: id } });
      const result = await tx.movie.update({
        where: { id },
        data: {
          ...data,
          genres: {
            create: genres.map((name) => ({
              genre: { connectOrCreate: { where: { name }, create: { name } } },
            })),
          },
        },
      });
      await tx.auditLog.create({
        data: { actorId: req.account!.id, action: 'MOVIE_UPDATED', targetId: id },
      });
      return result;
    });
  }
  @Post('movies/:id/delete') async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    await db.movie.update({ where: { id }, data: { deletedAt: new Date(), published: false } });
    await audit(req.account!.id, 'MOVIE_DELETED', id);
    return { ok: true };
  }
  @Post('movies/:id/publish') async publish(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { published } = parse(z.object({ published: z.boolean() }), body);
    return serial(async (tx) => {
      const episodes = await tx.episode.findMany({
        where: { movieId: id },
        include: { asset: true },
      });
      if (
        published &&
        (!episodes.length ||
          episodes.some((e) => e.asset?.status !== 'READY' || !e.asset?.verifiedAt))
      )
        throw new BadRequestException(
          'Mọi tập phải xử lý xong và được kiểm tra trước khi phát hành.',
        );
      await tx.episode.updateMany({ where: { movieId: id }, data: { published } });
      await tx.movie.update({ where: { id }, data: { published } });
      await tx.auditLog.create({
        data: {
          actorId: req.account!.id,
          action: published ? 'MOVIE_PUBLISHED' : 'MOVIE_UNPUBLISHED',
          targetId: id,
        },
      });
      return { ok: true };
    });
  }
  @Post('movies/:id/seasons') async season(
    @Req() req: AuthRequest,
    @Param('id') movieId: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    return db.season.create({
      data: {
        movieId,
        ...parse(
          z.object({
            number: z.coerce.number().int().min(1).max(100),
            title: z.string().min(1).max(100),
          }),
          body,
        ),
      },
    });
  }
  @Post('movies/:id/episodes') async episode(
    @Req() req: AuthRequest,
    @Param('id') movieId: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const data = parse(
      z.object({
        number: z.coerce.number().int().min(1).max(10000),
        title: z.string().min(1).max(200),
        seasonId: z.string().uuid(),
      }),
      body,
    );
    if (!(await db.season.findFirst({ where: { id: data.seasonId, movieId } })))
      throw new BadRequestException('Mùa phim không thuộc bộ phim.');
    return db.episode.create({ data: { ...data, movieId } });
  }
  @Post('episodes/:id/upload')
  @UseInterceptors(
    FileInterceptor('video', {
      storage: diskStorage({
        destination: '.runtime/uploads',
        filename: (_req, _file, cb) => cb(null, randomUUID() + '.mp4'),
      }),
      limits: { fileSize: 500 * 1024 * 1024, files: 1 },
      fileFilter: (_req, file, cb) =>
        cb(null, ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.mimetype)),
    }),
  )
  async upload(
    @Req() req: AuthRequest,
    @Param('id') episodeId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await authenticate(req, true);
    if (!file) throw new BadRequestException('Chọn MP4/WebM/MOV tối đa 500 MB.');
    try {
      const e = await db.episode.findUnique({ where: { id: episodeId }, include: { asset: true } });
      if (!e) throw new NotFoundException();
      if (e.published || e.asset)
        throw new BadRequestException('Tập đã có tài sản video; tạo tập mới để thay phiên bản.');
      const bytes = Buffer.alloc(16);
      const handle = await open(file.path, 'r');
      try {
        await handle.read(bytes, 0, bytes.length, 0);
      } finally {
        await handle.close();
      }
      if (
        !(
          bytes.subarray(4, 8).toString() === 'ftyp' ||
          bytes.subarray(0, 4).toString('hex') === '1a45dfa3'
        )
      )
        throw new BadRequestException('Nội dung không phải video được hỗ trợ.');
      const sourcePath = `sources/${randomUUID()}/source.mp4`;
      const size = await importObject(sourcePath, file.path);
      const asset = await serial(async (tx) => {
        const episode = await tx.episode.findUniqueOrThrow({
          where: { id: episodeId },
          include: { movie: true, asset: true },
        });
        if (episode.published || episode.asset || episode.movie.deletedAt)
          throw new BadRequestException('Tập phim không còn cho phép tải video.');
        return tx.videoAsset.create({
          data: {
            episodeId,
            sourcePath,
            drmEnabled: episode.movie.drmEnabled,
            bytes: BigInt(size),
            jobs: { create: {} },
          },
          include: { jobs: true },
        });
      });
      await enqueue(asset.jobs[0].id);
      await audit(req.account!.id, 'VIDEO_UPLOADED', asset.id);
      return asset;
    } finally {
      await unlink(file.path).catch(() => {});
    }
  }
  @Get('processing-jobs') async jobs(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return db.videoProcessingJob.findMany({
      include: { asset: { include: { episode: { include: { movie: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
  @Post('processing-jobs/:id/retry') async retry(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    const job = await db.videoProcessingJob.findUnique({
      where: { id },
      include: { asset: { include: { episode: true } } },
    });
    if (!job || job.status !== 'FAILED' || job.asset.episode.published)
      throw new BadRequestException('Chỉ thử lại tác vụ thất bại chưa phát hành.');
    await db.videoProcessingJob.update({
      where: { id },
      data: { status: 'QUEUED', error: null, progress: 0 },
    });
    await db.videoAsset.update({ where: { id: job.assetId }, data: { status: 'QUEUED' } });
    await enqueue(id);
    return { ok: true };
  }
  @Post('assets/:id/verify') async verify(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    const asset = await db.videoAsset.findUnique({ where: { id }, include: { key: true } });
    if (!asset || asset.status !== 'READY' || (asset.drmEnabled && !asset.key))
      throw new BadRequestException('Video chưa sẵn sàng.');
    const preview = await db.playbackSession.findFirst({
      where: {
        userId: req.account!.id,
        episodeId: asset.episodeId,
        preview: true,
        ...(asset.drmEnabled
          ? { licenses: { some: { success: true } } }
          : { lastSeenAt: { gt: db.playbackSession.fields.createdAt } }),
      },
    });
    if (!preview)
      throw new BadRequestException(
        'Hãy mở Preview và kiểm tra video trước khi xác nhận (video DRM cần nhận license thành công).',
      );
    await db.videoAsset.update({
      where: { id },
      data: { verifiedAt: new Date(), verifiedBy: req.account!.id },
    });
    await audit(req.account!.id, 'VIDEO_VERIFIED', id);
    return { ok: true };
  }
  @Get('access-requests') async requests(
    @Req() req: AuthRequest,
    @Query('status') status?: string,
  ) {
    await authenticate(req, true);
    return db.accessRequest.findMany({
      where: status ? { status: parse(z.enum(['PENDING', 'APPROVED', 'REJECTED']), status) } : {},
      include: {
        user: { select: { id: true, name: true, email: true } },
        movie: { select: { id: true, title: true, poster: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
  @Post('access-requests/review') async review(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { ids, approved, days, reason } = parse(
      z.object({
        ids: z.array(z.string().uuid()).min(1).max(50),
        approved: z.boolean(),
        days: daysSchema.default(7),
        reason: z.string().max(1000).default(''),
      }),
      body,
    );
    if (!approved && !reason.trim()) throw new BadRequestException('Nhập lý do từ chối.');
    return serial(async (tx) => {
      for (const id of [...new Set(ids)]) {
        const request = await tx.accessRequest.findUnique({
          where: { id },
          include: { movie: true },
        });
        if (!request || request.status !== 'PENDING')
          throw new BadRequestException('Yêu cầu đã được xử lý.');
        await tx.accessRequest.update({
          where: { id },
          data: {
            status: approved ? 'APPROVED' : 'REJECTED',
            reason,
            reviewedBy: req.account!.id,
            reviewedAt: new Date(),
          },
        });
        if (approved)
          await grant(tx, request.userId, request.movieId, days, 'REQUEST', id, req.account!.id);
        await tx.notification.create({
          data: {
            userId: request.userId,
            title: approved ? 'Yêu cầu được phê duyệt' : 'Yêu cầu bị từ chối',
            message: `${request.movie.title}: ${approved ? `quyền xem ${days} ngày` : reason}`,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: req.account!.id,
            action: approved ? 'REQUEST_APPROVED' : 'REQUEST_REJECTED',
            targetId: id,
          },
        });
      }
      return { ok: true };
    });
  }
  @Get('activation-codes') async codes(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return db.activationCode.findMany({
      select: {
        id: true,
        hint: true,
        movie: true,
        maxUses: true,
        uses: true,
        expiresAt: true,
        entitlementDays: true,
        disabledAt: true,
        targetUserId: true,
        createdAt: true,
        redemptions: { include: { user: { select: { email: true, name: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
  @Post('activation-codes') async code(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const data = parse(
      z.object({
        movieId: z.string().uuid(),
        maxUses: z.coerce.number().int().min(1).max(1000).default(1),
        codeHours: z.coerce.number().int().min(1).max(8760).nullable().default(24),
        entitlementDays: daysSchema.nullable().default(7),
        targetUserId: z.string().uuid().optional(),
      }),
      body,
    );
    const code = 'COMNGON-' + opaque(24);
    const { codeHours, ...rest } = data;
    const record = await db.activationCode.create({
      data: {
        ...rest,
        codeHash: hash(code),
        hint: code.slice(-6),
        expiresAt: codeHours === null ? null : new Date(Date.now() + codeHours * 3600000),
        createdBy: req.account!.id,
      },
    });
    await audit(req.account!.id, 'CODE_CREATED', record.id);
    const url = `${process.env.USER_ORIGIN}/activate#code=${encodeURIComponent(code)}`;
    return { id: record.id, code, url, qr: await QRCode.toDataURL(url, { margin: 2, width: 280 }) };
  }
  @Post('activation-codes/:id/disable') async disable(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    await authenticate(req, true);
    await db.activationCode.update({ where: { id }, data: { disabledAt: new Date() } });
    await audit(req.account!.id, 'CODE_DISABLED', id);
    return { ok: true };
  }
  @Get('entitlements') async rights(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return db.entitlement.findMany({
      include: {
        user: { select: { id: true, email: true, name: true } },
        movie: { select: { id: true, title: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
  }
  @Post('entitlements') async right(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { userId, movieId, days } = parse(
      z.object({ userId: z.string().uuid(), movieId: z.string().uuid(), days: daysSchema }),
      body,
    );
    return serial(async (tx) => {
      const result = await grant(
        tx,
        userId,
        movieId,
        days,
        'ADMIN',
        req.account!.id,
        req.account!.id,
      );
      await tx.auditLog.create({
        data: { actorId: req.account!.id, action: 'ENTITLEMENT_GRANTED', targetId: result.id },
      });
      await tx.notification.create({
        data: {
          userId,
          title: 'Quyền xem được cập nhật',
          message: `Quản trị viên đã cấp thêm ${days} ngày xem.`,
        },
      });
      return result;
    });
  }
  @Post('entitlements/:id/revoke') async revoke(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    return db.$transaction(async (tx) => {
      const e = await tx.entitlement.update({ where: { id }, data: { revokedAt: new Date() } });
      await tx.playbackSession.updateMany({
        where: { userId: e.userId, episode: { movieId: e.movieId } },
        data: { revokedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          userId: e.userId,
          title: 'Quyền xem đã thu hồi',
          message: 'Quản trị viên đã thu hồi quyền xem một bộ phim.',
        },
      });
      await tx.auditLog.create({
        data: { actorId: req.account!.id, action: 'ENTITLEMENT_REVOKED', targetId: id },
      });
      return { ok: true };
    });
  }
  @Get('users') async users(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return (await db.user.findMany({ orderBy: { createdAt: 'desc' }, take: 200 })).map(safeUser);
  }
  @Post('users/:id/block') async block(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { blocked } = parse(z.object({ blocked: z.boolean() }), body);
    if (id === req.account!.id) throw new BadRequestException('Không thể khóa chính mình.');
    await serial(async (tx) => {
      const target = await tx.user.findUniqueOrThrow({ where: { id } });
      if (
        blocked &&
        target.roleName === 'ADMIN' &&
        (await tx.user.count({ where: { roleName: 'ADMIN', blocked: false } })) <= 1
      )
        throw new BadRequestException('Phải giữ một Admin hoạt động.');
      await tx.user.update({ where: { id }, data: { blocked } });
      if (blocked) {
        await tx.userSession.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } });
        await tx.playbackSession.updateMany({
          where: { userId: id },
          data: { revokedAt: new Date() },
        });
      }
      await tx.auditLog.create({
        data: {
          actorId: req.account!.id,
          action: blocked ? 'USER_BLOCKED' : 'USER_UNBLOCKED',
          targetId: id,
        },
      });
    });
    return { ok: true };
  }
  @Post('users/:id/revoke-sessions') async revokeSessions(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    await authenticate(req, true);
    await db.$transaction([
      db.userSession.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } }),
      db.playbackSession.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } }),
    ]);
    await audit(req.account!.id, 'SESSIONS_REVOKED', id);
    return { ok: true };
  }
  @Post('drm/proof') async drmProof(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { episodeId } = parse(z.object({ episodeId: z.string().uuid() }), body);
    const result = await proveDrm(episodeId);
    const { frame: _frame, ...summary } = result;
    await audit(req.account!.id, 'DRM_PROOF', episodeId, JSON.stringify(summary));
    return result;
  }
  @Get('drm') async drm(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return {
      keys: await db.drmKey.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          kid: true,
          version: true,
          createdAt: true,
          asset: {
            select: {
              status: true,
              verifiedAt: true,
              duration: true,
              episode: {
                select: {
                  id: true,
                  title: true,
                  movie: { select: { title: true, demo: true, deletedAt: true } },
                },
              },
            },
          },
        },
        take: 200,
      }),
      logs: await db.licenseLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    };
  }
  @Get('audit-logs') async logs(@Req() req: AuthRequest, @Query('q') query = '') {
    await authenticate(req, true);
    const q = parse(z.string().max(100), query);
    return {
      logs: await db.auditLog.findMany({
        where: q
          ? {
              OR: [{ action: { contains: q, mode: 'insensitive' } }, { targetId: { contains: q } }],
            }
          : {},
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      sessions: await db.playbackSession.findMany({
        where: q ? { watermark: { contains: q, mode: 'insensitive' } } : {},
        include: {
          user: { select: { name: true, email: true } },
          episode: { include: { movie: { select: { title: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    };
  }
}
