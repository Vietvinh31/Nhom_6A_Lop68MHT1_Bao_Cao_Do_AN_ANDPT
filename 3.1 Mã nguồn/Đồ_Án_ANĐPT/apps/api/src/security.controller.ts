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
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { db } from '../../../packages/database/client';
import { hash, entitlementActive } from '../../../packages/config/security';
import { putObject } from '../../../packages/config/storage';
import { authenticate, AuthRequest, parse, audit, serial } from './context';
import { redactEvidence, securityEvent } from './security-events';

const userSelect = { id: true, name: true, email: true, roleName: true, blocked: true } as const;
const fingerprintSelect = {
  id: true,
  code: true,
  userId: true,
  episodeId: true,
  status: true,
  method: true,
  metrics: true,
  error: true,
  createdAt: true,
  revokedAt: true,
  user: { select: userSelect },
  episode: { select: { title: true, movie: { select: { title: true } } } },
} as const;
const clean = z.string().max(4000).transform(redactEvidence);
const moduleName = z.enum([
  'IAM',
  'DRM',
  'MEDIA',
  'ACCESS',
  'UPLOAD',
  'WEB',
  'DEPENDENCY',
  'TRACING',
]);
const reportSchema = z.object({
  title: z.string().min(3).max(120),
  tool: z.enum([
    'Jest',
    'Playwright',
    'Integration',
    'Dependency Audit',
    'OWASP ZAP',
    'Burp Suite',
    'Postman',
    'Manual',
  ]),
  scope: z.literal('COMNGON_LOCAL'),
  executedAt: z.iso.datetime(),
  results: z
    .array(
      z.object({
        key: z.string().regex(/^[a-zA-Z0-9_.:-]{1,100}$/),
        title: z.string().min(3).max(200),
        module: moduleName,
        status: z.enum(['PASS', 'FAIL', 'SKIPPED']),
        evidence: clean,
      }),
    )
    .max(500),
  vulnerabilities: z
    .array(
      z.object({
        title: z.string().min(3).max(200),
        module: moduleName,
        severity: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
        description: clean,
        evidence: clean,
        remediation: clean,
      }),
    )
    .max(100)
    .default([]),
});
@Controller('admin/security')
export class SecurityController {
  @Get('identity') async identity(@Req() req: AuthRequest) {
    await authenticate(req, true);
    const [users, devices, sessions, roles, policy] = await Promise.all([
      db.user.findMany({
        select: { ...userSelect, totpSecret: true },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      db.userDevice.findMany({
        select: {
          id: true,
          label: true,
          lastSeenAt: true,
          createdAt: true,
          revokedAt: true,
          user: { select: userSelect },
        },
        orderBy: { lastSeenAt: 'desc' },
        take: 200,
      }),
      db.userSession.findMany({
        where: { revokedAt: null, expiresAt: { gt: new Date() } },
        select: {
          id: true,
          user: { select: userSelect },
          device: { select: { label: true } },
          createdAt: true,
          expiresAt: true,
          mfaVerified: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      db.role.findMany({ select: { name: true, _count: { select: { users: true } } } }),
      db.securityPolicy.findUnique({ where: { id: 'default' } }),
    ]);
    return {
      users: users.map(({ totpSecret, ...u }) => ({ ...u, mfaEnabled: !!totpSecret })),
      devices,
      sessions,
      roles,
      policy: policy || {
        maxPlaybackSessions: Number(process.env.MAX_PLAYBACK_SESSIONS || 2),
        watermarkOpacity: 0.5,
      },
    };
  }
  @Post('policy') async policy(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const data = parse(
      z.object({
        maxPlaybackSessions: z.number().int().min(1).max(5),
        watermarkOpacity: z.number().min(0.2).max(0.8),
      }),
      body,
    );
    await serial(async (tx) => {
      await tx.securityPolicy.upsert({
        where: { id: 'default' },
        create: { id: 'default', ...data, updatedBy: req.account!.id },
        update: { ...data, updatedBy: req.account!.id },
      });
      // Apply a lower limit immediately instead of grandfathering excess sessions.
      const live = await tx.playbackSession.findMany({
        where: {
          revokedAt: null,
          expiresAt: { gt: new Date() },
          lastSeenAt: { gt: new Date(Date.now() - 90000) },
        },
        orderBy: { createdAt: 'desc' },
      });
      const counts = new Map<string, number>();
      const excess = live.filter((p) => {
        const n = (counts.get(p.userId) || 0) + 1;
        counts.set(p.userId, n);
        return n > data.maxPlaybackSessions;
      });
      await tx.playbackSession.updateMany({
        where: { id: { in: excess.map((p) => p.id) } },
        data: { revokedAt: new Date() },
      });
    });
    await audit(req.account!.id, 'SECURITY_POLICY_UPDATED');
    return { ok: true };
  }
  @Post('roles/:id') async role(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { role } = parse(z.object({ role: z.enum(['USER', 'ADMIN']) }), body);
    if (id === req.account!.id) throw new BadRequestException('Không đổi vai trò của chính mình.');
    await serial(async (tx) => {
      const target = await tx.user.findUniqueOrThrow({ where: { id } });
      if (role === 'ADMIN' && (!target.totpSecret || target.blocked))
        throw new BadRequestException(
          'Người dùng phải đăng ký MFA và không bị khóa trước khi trở thành Admin.',
        );
      if (
        target.roleName === 'ADMIN' &&
        role === 'USER' &&
        (await tx.user.count({ where: { roleName: 'ADMIN', blocked: false } })) <= 1
      )
        throw new BadRequestException('Phải giữ ít nhất một Admin hoạt động.');
      await tx.user.update({ where: { id }, data: { roleName: role } });
      await tx.userSession.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } });
      await tx.playbackSession.updateMany({
        where: { userId: id },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({
        data: { actorId: req.account!.id, action: 'ROLE_CHANGED', targetId: id, detail: role },
      });
    });
    return { ok: true };
  }
  @Post('sessions/:id/revoke') async session(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    await db.$transaction([
      db.userSession.update({ where: { id }, data: { revokedAt: new Date() } }),
      db.playbackSession.updateMany({
        where: { loginSessionId: id },
        data: { revokedAt: new Date() },
      }),
    ]);
    await audit(req.account!.id, 'SESSION_REVOKED', id);
    return { ok: true };
  }
  @Post('devices/:id/revoke') async device(@Req() req: AuthRequest, @Param('id') id: string) {
    await authenticate(req, true);
    await db.$transaction([
      db.userDevice.update({ where: { id }, data: { revokedAt: new Date() } }),
      db.userSession.updateMany({ where: { deviceId: id }, data: { revokedAt: new Date() } }),
      db.playbackSession.updateMany({
        where: { loginSession: { deviceId: id } },
        data: { revokedAt: new Date() },
      }),
    ]);
    await audit(req.account!.id, 'DEVICE_REVOKED', id);
    return { ok: true };
  }
  @Get('monitoring') async monitoring(@Req() req: AuthRequest) {
    await authenticate(req, true);
    const [events, total, open, active] = await Promise.all([
      db.securityEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }),
      db.securityEvent.count(),
      db.securityEvent.count({ where: { acknowledgedAt: null } }),
      db.playbackSession.count({
        where: {
          revokedAt: null,
          expiresAt: { gt: new Date() },
          lastSeenAt: { gt: new Date(Date.now() - 90000) },
        },
      }),
    ]);
    return { events, total, open, active };
  }
  @Post('events/:id/acknowledge') async acknowledge(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    await authenticate(req, true);
    await db.securityEvent.update({
      where: { id },
      data: { acknowledgedAt: new Date(), acknowledgedBy: req.account!.id },
    });
    await audit(req.account!.id, 'SECURITY_EVENT_ACKNOWLEDGED', id);
    return { ok: true };
  }
  @Get('assessment') async assessment(@Req() req: AuthRequest) {
    await authenticate(req, true);
    const [reports, cases, vulnerabilities, totalCases] = await Promise.all([
      db.securityReport.findMany({
        orderBy: { importedAt: 'desc' },
        take: 100,
        include: { _count: { select: { results: true, vulnerabilities: true } } },
      }),
      db.securityTestCase.findMany({
        include: { results: { orderBy: { executedAt: 'desc' }, take: 1 } },
        take: 500,
      }),
      db.vulnerabilityReport.findMany({
        include: { retestResult: { include: { testCase: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 200,
      }),
      db.securityTestCase.count(),
    ]);
    const results = cases.flatMap((c) =>
      c.results.map((r) => ({ ...r, testCase: { title: c.title, module: c.module, key: c.key } })),
    );
    return {
      reports,
      results,
      vulnerabilities,
      totalCases,
      displayedCases: cases.length,
      passed: results.filter((r) => r.status === 'PASS').length,
      failed: results.filter((r) => r.status === 'FAIL').length,
      skipped: results.filter((r) => r.status === 'SKIPPED').length,
    };
  }
  @Post('assessment/import') async importReport(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const data = parse(reportSchema, body);
    if (!data.results.length && !data.vulnerabilities.length)
      throw new BadRequestException('Báo cáo phải có kết quả thực tế.');
    if (new Date(data.executedAt).getTime() > Date.now() + 60000)
      throw new BadRequestException('Thời gian kiểm thử không được ở tương lai.');
    if (new Set(data.results.map((r) => r.key)).size !== data.results.length)
      throw new BadRequestException('Case key bị trùng trong báo cáo.');
    const digest = hash(JSON.stringify(data));
    const result = await serial(async (tx) => {
      const report = await tx.securityReport.create({
        data: {
          title: redactEvidence(data.title),
          tool: data.tool,
          scope: data.scope,
          digest,
          executedAt: new Date(data.executedAt),
          importedBy: req.account!.id,
        },
      });
      for (const item of data.results) {
        const testCase = await tx.securityTestCase.upsert({
          where: { key: item.key },
          create: { key: item.key, title: redactEvidence(item.title), module: item.module },
          update: {},
        });
        if (testCase.module !== item.module)
          throw new BadRequestException('Case key đã thuộc module khác.');
        await tx.securityTestResult.create({
          data: {
            caseId: testCase.id,
            reportId: report.id,
            status: item.status,
            evidence: item.evidence,
            executedAt: new Date(data.executedAt),
          },
        });
      }
      for (const v of data.vulnerabilities)
        await tx.vulnerabilityReport.create({
          data: { ...v, title: redactEvidence(v.title), reportId: report.id },
        });
      return report;
    });
    await audit(req.account!.id, 'SECURITY_REPORT_IMPORTED', result.id);
    return { id: result.id };
  }
  @Post('vulnerabilities/:id') async vulnerability(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const data = parse(
      z.object({
        status: z.enum(['OPEN', 'IN_PROGRESS', 'FIXED', 'ACCEPTED']),
        remediation: clean,
        retestResultId: z.string().uuid().optional(),
      }),
      body,
    );
    const finding = await db.vulnerabilityReport.findUniqueOrThrow({
      where: { id },
      include: { report: true },
    });
    if (data.status === 'FIXED') {
      const retest =
        data.retestResultId &&
        (await db.securityTestResult.findUnique({
          where: { id: data.retestResultId },
          include: { testCase: true },
        }));
      if (
        !retest ||
        retest.status !== 'PASS' ||
        retest.testCase.module !== finding.module ||
        retest.executedAt <= finding.report.executedAt ||
        !data.remediation.trim()
      )
        throw new BadRequestException('Cần kết quả PASS mới hơn, cùng module và mô tả khắc phục.');
    }
    await db.vulnerabilityReport.update({
      where: { id },
      data: { ...data, retestResultId: data.status === 'FIXED' ? data.retestResultId : null },
    });
    await audit(req.account!.id, 'VULNERABILITY_UPDATED', id, data.status);
    return { ok: true };
  }
  @Get('tracing') async tracing(@Req() req: AuthRequest, @Query('q') query = '') {
    await authenticate(req, true);
    const q = parse(z.string().max(100), query);
    return {
      sessions: await db.playbackSession.findMany({
        where: q
          ? { OR: [{ watermark: { contains: q, mode: 'insensitive' } }, { id: { equals: q } }] }
          : {},
        select: {
          id: true,
          watermark: true,
          fingerprintId: true,
          createdAt: true,
          lastSeenAt: true,
          revokedAt: true,
          user: { select: userSelect },
          episode: { select: { title: true, movie: { select: { title: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      fingerprints: await db.fingerprintRecord.findMany({
        where: q ? { code: { contains: q, mode: 'insensitive' } } : {},
        select: fingerprintSelect,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      investigations: await db.tracingInvestigation.findMany({
        select: {
          id: true,
          title: true,
          notes: true,
          status: true,
          sessionCode: true,
          sourceSha256: true,
          extractedCode: true,
          result: true,
          error: true,
          createdAt: true,
          fingerprint: { select: fingerprintSelect },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    };
  }
  @Post('fingerprints') async fingerprint(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { userId, episodeId } = parse(
      z.object({ userId: z.string().uuid(), episodeId: z.string().uuid() }),
      body,
    );
    const episode = await db.episode.findUniqueOrThrow({
      where: { id: episodeId },
      include: { movie: true, asset: true },
    });
    const right = await db.entitlement.findUnique({
      where: { userId_movieId: { userId, movieId: episode.movieId } },
    });
    if (
      !episode.movie.demo ||
      !episode.published ||
      episode.asset?.status !== 'READY' ||
      !episode.asset.drmEnabled ||
      episode.asset.duration > 30 ||
      !entitlementActive(right)
    )
      throw new BadRequestException(
        'Thử nghiệm chỉ dùng tập DEMO đã phát hành ≤30 giây và người nhận có quyền.',
      );
    const row = await db.fingerprintRecord.create({
      data: {
        code: randomBytes(4).toString('hex').toUpperCase(),
        userId,
        episodeId,
        createdBy: req.account!.id,
      },
      select: { id: true, code: true, status: true },
    });
    await audit(req.account!.id, 'FINGERPRINT_QUEUED', row.id);
    return row;
  }
  @Post('fingerprints/:id/revoke') async revokeFingerprint(
    @Req() req: AuthRequest,
    @Param('id') id: string,
  ) {
    await authenticate(req, true);
    await db.$transaction([
      db.fingerprintRecord.update({ where: { id }, data: { revokedAt: new Date() } }),
      db.playbackSession.updateMany({
        where: { fingerprintId: id },
        data: { revokedAt: new Date() },
      }),
    ]);
    await audit(req.account!.id, 'FINGERPRINT_REVOKED', id);
    return { ok: true };
  }
  @Post('investigations') async investigation(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const data = parse(
      z.object({
        title: z.string().min(3).max(120),
        notes: clean.default(''),
        sessionCode: z
          .string()
          .regex(/^CN-[A-Z0-9_-]+$/)
          .optional(),
      }),
      body,
    );
    if (
      data.sessionCode &&
      !(await db.playbackSession.findUnique({ where: { watermark: data.sessionCode } }))
    )
      throw new BadRequestException('Không tìm thấy mã phiên.');
    const row = await db.tracingInvestigation.create({
      data: { ...data, title: redactEvidence(data.title), createdBy: req.account!.id },
    });
    await audit(req.account!.id, 'INVESTIGATION_OPENED', row.id);
    return { id: row.id };
  }
  @Post('investigations/:id/upload')
  @UseInterceptors(FileInterceptor('video', { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
  async evidence(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    await authenticate(req, true);
    if (!file || file.mimetype !== 'video/mp4' || file.buffer.subarray(4, 8).toString() !== 'ftyp')
      throw new BadRequestException('Chỉ nhận MP4 ≤50 MB; phân tích tối đa 30 giây.');
    const key = `investigations/${id}/${randomBytes(8).toString('hex')}.mp4`;
    await serial(async (tx) => {
      const row = await tx.tracingInvestigation.findUniqueOrThrow({ where: { id } });
      if (row.sourcePath)
        throw new BadRequestException('Mẫu điều tra bất biến. Hãy tạo hồ sơ mới cho mẫu khác.');
      await putObject(key, file.buffer, 'video/mp4');
      await tx.tracingInvestigation.update({
        where: { id },
        data: { sourcePath: key, sourceSha256: hash(file.buffer), status: 'QUEUED' },
      });
    });
    await audit(req.account!.id, 'INVESTIGATION_EVIDENCE_UPLOADED', id);
    return { ok: true };
  }
  @Post('investigations/:id/close') async close(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    await authenticate(req, true);
    const { notes } = parse(z.object({ notes: clean.refine((v) => v.length >= 3) }), body);
    const row = await db.tracingInvestigation.findUniqueOrThrow({ where: { id } });
    if (['QUEUED', 'PROCESSING'].includes(row.status))
      throw new BadRequestException('Chờ phân tích hoàn tất.');
    await db.tracingInvestigation.update({ where: { id }, data: { notes, status: 'CLOSED' } });
    await audit(req.account!.id, 'INVESTIGATION_CLOSED', id);
    return { ok: true };
  }
  @Get('watermarks') async watermarks(@Req() req: AuthRequest) {
    await authenticate(req, true);
    return db.watermarkRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }
  @Post('watermarks') async watermark(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req, true);
    const { owner } = parse(z.object({ owner: z.string().min(3).max(80) }), body);
    const row = await db.watermarkRecord.create({
      data: {
        owner: redactEvidence(owner),
        code: randomBytes(4).toString('hex').toUpperCase(),
        createdBy: req.account!.id,
      },
    });
    await securityEvent(
      'WATERMARK_LAB_QUEUED',
      'LOW',
      'Thí nghiệm DCT trên ảnh mẫu nội bộ, không thay đổi video production.',
      req,
    );
    return { id: row.id };
  }
}
