import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  NotFoundException,
} from '@nestjs/common';
import { Response } from 'express';
import { z } from 'zod';
import { db } from '../../../packages/database/client';
import { accessState } from '../../../packages/config/security';
import { getObject } from '../../../packages/config/storage';
import { authenticate, AuthRequest, optionalAuth, parse } from './context';
const include = {
  genres: { include: { genre: true } },
  episodes: {
    select: {
      id: true,
      title: true,
      number: true,
      seasonId: true,
      published: true,
      asset: {
        select: {
          id: true,
          duration: true,
          status: true,
          verifiedAt: true,
          createdAt: true,
          previewPath: true,
          previewImagePath: true,
          posterPath: true,
          previewDuration: true,
          previewCreatedAt: true,
        },
      },
    },
  },
  seasons: true,
} as const;
async function viewCounts() {
  const rows = await db.$queryRaw<{ movieId: string; views: bigint }[]>`
    SELECT e."movieId", COUNT(p.id) AS views
    FROM "Episode" e JOIN "PlaybackSession" p ON p."episodeId" = e.id
    WHERE p.preview = false GROUP BY e."movieId"`;
  return new Map(rows.map((r) => [r.movieId, Number(r.views)]));
}
async function decorate(movies: any[], userId?: string) {
  const views = await viewCounts();
  const ids = movies.map((m) => m.id);
  const [rights, requests, favorites] = userId
    ? await Promise.all([
        db.entitlement.findMany({ where: { userId, movieId: { in: ids } } }),
        db.accessRequest.findMany({
          where: { userId, movieId: { in: ids } },
          orderBy: { createdAt: 'desc' },
        }),
        db.favorite.findMany({ where: { userId, movieId: { in: ids } } }),
      ])
    : [[], [], []];
  return movies.map((m) => {
    const e = rights.find((e) => e.movieId === m.id);
    const preview = m.episodes
      .filter(
        (ep: any) =>
          ep.published &&
          ep.asset?.status === 'READY' &&
          ep.asset.verifiedAt &&
          ep.asset.previewPath &&
          ep.asset.previewImagePath &&
          ep.asset.posterPath &&
          ep.asset.previewDuration > 0 &&
          ep.asset.previewDuration <= 8,
      )
      .map((ep: any) => ep.asset)
      .sort((a: any, b: any) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const previewUrl = preview ? `/api/v1/catalog-media/${preview.id}` : null;
    return {
      ...m,
      poster: previewUrl && m.poster.startsWith('/art/') ? `${previewUrl}/poster.jpg` : m.poster,
      backdrop:
        previewUrl && m.backdrop.startsWith('/art/') ? `${previewUrl}/backdrop.jpg` : m.backdrop,
      heroPreview: preview
        ? {
            url: `${previewUrl}/preview.mp4`,
            image: `${previewUrl}/backdrop.jpg`,
            duration: preview.previewDuration,
            uploadedAt: preview.createdAt,
            generatedAt: preview.previewCreatedAt,
          }
        : null,
      viewCount: views.get(m.id) || 0,
      genres: m.genres.map((g: any) => g.genre.name),
      episodes: m.episodes
        .filter((e: any) => e.published)
        .map((ep: any) => ({
          ...ep,
          asset: ep.asset ? { duration: ep.asset.duration, status: ep.asset.status } : null,
        })),
      access: accessState(e || null, requests.find((r) => r.movieId === m.id)?.status),
      expiresAt: e?.expiresAt,
      favorite: favorites.some((f) => f.movieId === m.id),
    };
  });
}
@Controller()
export class CatalogController {
  @Get('home/featured') async featured(@Req() req: AuthRequest) {
    const user = await optionalAuth(req);
    // Query upload dates directly, so a new film is not buried behind 100 featured items.
    const recent = await db.videoAsset.findMany({
      where: {
        status: 'READY',
        verifiedAt: { not: null },
        previewPath: { not: null },
        previewDuration: { gt: 0, lte: 8 },
        episode: { published: true, movie: { published: true, deletedAt: null } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      distinct: ['episodeId'],
      take: 100,
      select: { episode: { select: { movieId: true } } },
    });
    const ids = [...new Set(recent.map((asset) => asset.episode.movieId))].slice(0, 6);
    const latest = ids.length
      ? await db.movie.findMany({
          where: { id: { in: ids }, published: true, deletedAt: null },
          include,
        })
      : [];
    latest.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    const fallback = await db.movie.findMany({
      where: { published: true, deletedAt: null, id: { notIn: ids } },
      include,
      orderBy: [{ featured: 'desc' }, { createdAt: 'desc' }],
      take: 6 - latest.length,
    });
    return decorate([...latest, ...fallback], user?.id);
  }
  @Get('catalog-media/:id/:file') async promotionalMedia(
    @Param('id') id: string,
    @Param('file') file: string,
    @Req() req: AuthRequest,
    @Res() res: Response,
  ) {
    if (
      !/^[0-9a-f-]{36}$/i.test(id) ||
      !['preview.mp4', 'backdrop.jpg', 'poster.jpg'].includes(file)
    )
      throw new NotFoundException();
    const asset = await db.videoAsset.findFirst({
      where: {
        id,
        status: 'READY',
        verifiedAt: { not: null },
        previewDuration: { gt: 0, lte: 8 },
        episode: { published: true, movie: { published: true, deletedAt: null } },
      },
      select: { previewPath: true, previewImagePath: true, posterPath: true },
    });
    const key =
      asset &&
      (file === 'preview.mp4'
        ? asset.previewPath
        : file === 'backdrop.jpg'
          ? asset.previewImagePath
          : asset.posterPath);
    // A closed mapping prevents this public route from ever serving sources or encrypted assets.
    if (!key || key !== `previews/${id}/${file}`) throw new NotFoundException();
    const data = await getObject(key).catch(() => {
      throw new NotFoundException();
    });
    res.set({
      'Content-Type': file.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg',
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      const start = match?.[1] ? Number(match[1]) : Math.max(0, data.length - Number(match?.[2]));
      const end =
        match?.[1] && match[2] ? Math.min(Number(match[2]), data.length - 1) : data.length - 1;
      if (
        !match ||
        (!match[1] && !match[2]) ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 0 ||
        start >= data.length ||
        end < start
      ) {
        res.status(416).set('Content-Range', `bytes */${data.length}`).end();
        return;
      }
      res
        .status(206)
        .set('Content-Range', `bytes ${start}-${end}/${data.length}`)
        .send(data.subarray(start, end + 1));
      return;
    }
    res.send(data);
  }
  @Get('health') async health() {
    await db.$queryRaw`SELECT 1`;
    return { status: 'ok', service: 'ComNgon API' };
  }
  @Get('movies') async movies(@Req() req: AuthRequest, @Query() query: any) {
    const user = await optionalAuth(req);
    const q = parse(
      z.object({
        q: z.string().max(100).optional(),
        genre: z.string().max(80).optional(),
        kind: z.enum(['MOVIE', 'SERIES']).optional(),
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(24),
        sort: z.enum(['new', 'title', 'featured', 'popular']).default('featured'),
      }),
      query,
    );
    const where: any = { published: true, deletedAt: null };
    if (q.q)
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { cast: { contains: q.q, mode: 'insensitive' } },
      ];
    if (q.genre) where.genres = { some: { genre: { name: q.genre } } };
    if (q.kind) where.kind = q.kind;
    if (q.sort === 'popular') {
      const views = await viewCounts();
      const candidates = await db.movie.findMany({ where, select: { id: true, createdAt: true } });
      candidates.sort(
        (a, b) =>
          (views.get(b.id) || 0) - (views.get(a.id) || 0) ||
          b.createdAt.getTime() - a.createdAt.getTime(),
      );
      const ids = candidates.slice((q.page - 1) * q.limit, q.page * q.limit).map((m) => m.id);
      const items = await db.movie.findMany({ where: { id: { in: ids } }, include });
      items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      return {
        items: await decorate(items, user?.id),
        total: candidates.length,
        page: q.page,
        limit: q.limit,
      };
    }
    const [items, total] = await Promise.all([
      db.movie.findMany({
        where,
        include,
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        orderBy:
          q.sort === 'title'
            ? { title: 'asc' }
            : q.sort === 'new'
              ? { createdAt: 'desc' }
              : [{ featured: 'desc' }, { createdAt: 'desc' }],
      }),
      db.movie.count({ where }),
    ]);
    return { items: await decorate(items, user?.id), total, page: q.page, limit: q.limit };
  }
  @Get('movies/:id') async detail(@Req() req: AuthRequest, @Param('id') id: string) {
    const user = await optionalAuth(req);
    const movie = await db.movie.findFirst({
      where: { OR: [{ id }, { slug: id }], published: true, deletedAt: null },
      include,
    });
    if (!movie) throw new NotFoundException('Không tìm thấy phim.');
    return (await decorate([movie], user?.id))[0];
  }
  @Get('genres') genres() {
    return db.genre.findMany({ orderBy: { name: 'asc' } });
  }
  @Get('library') async library(@Req() req: AuthRequest) {
    await authenticate(req);
    const movies = await db.movie.findMany({
      where: { published: true, deletedAt: null },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return decorate(movies, req.account!.id);
  }
  @Post('favorites/:id') async favorite(@Req() req: AuthRequest, @Param('id') movieId: string) {
    await authenticate(req);
    if (!(await db.movie.findFirst({ where: { id: movieId, published: true, deletedAt: null } })))
      throw new NotFoundException();
    const key = { userId: req.account!.id, movieId };
    const exists = await db.favorite.findUnique({ where: { userId_movieId: key } });
    if (exists) await db.favorite.delete({ where: { userId_movieId: key } });
    else await db.favorite.create({ data: key });
    return { favorite: !exists };
  }
  @Get('history') async history(@Req() req: AuthRequest) {
    await authenticate(req);
    return db.watchHistory.findMany({
      where: { userId: req.account!.id },
      include: { episode: { include: { movie: true } } },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }
  @Get('notifications') async notifications(@Req() req: AuthRequest) {
    await authenticate(req);
    return db.notification.findMany({
      where: { userId: req.account!.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
  @Post('notifications/read') async read(@Req() req: AuthRequest, @Body() _body: unknown) {
    await authenticate(req);
    await db.notification.updateMany({
      where: { userId: req.account!.id, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}
