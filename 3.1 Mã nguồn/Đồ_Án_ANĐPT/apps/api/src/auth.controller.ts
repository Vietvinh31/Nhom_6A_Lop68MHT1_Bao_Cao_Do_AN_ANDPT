import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import type { Response } from 'express';
import bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import { z } from 'zod';
import { createTransport } from 'nodemailer';
import QRCode from 'qrcode';
import { mkdir, writeFile } from 'node:fs/promises';
import { db } from '../../../packages/database/client';
import { hash, opaque, unseal, seal } from '../../../packages/config/security';
import { loginFailure, securityEvent } from './security-events';
import {
  authenticate,
  AuthRequest,
  parse,
  safeUser,
  audit,
  serial,
  sessionCookie,
} from './context';
const credentials = z.object({
  email: z
    .email()
    .max(254)
    .transform((s) => s.toLowerCase()),
  password: z.string().min(10).max(128),
});
const cookieOptions = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: 'lax' as const,
  path: '/',
};
@Controller('auth')
export class AuthController {
  @Post('register') async register(@Body() body: unknown) {
    const data = parse(credentials.extend({ name: z.string().trim().min(2).max(80) }), body);
    if (/^drm-lab-.*@example\.test$/i.test(data.email))
      throw new BadRequestException('Địa chỉ này dành riêng cho phiên kiểm thử nội bộ.');
    const user = await db.user.create({
      data: {
        ...data,
        password: undefined,
        passwordHash: await bcrypt.hash(data.password, 12),
      } as any,
    });
    await audit(user.id, 'AUTH_REGISTER', user.id);
    return { user: safeUser(user) };
  }
  @Post('login') async login(
    @Req() req: AuthRequest,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    const data = parse(
      z.object({
        email: z
          .string()
          .trim()
          .min(1)
          .max(254)
          .transform((s) => s.toLowerCase()),
        password: z.string().min(1).max(128),
      }),
      body,
    );
    const demo = process.env.DEMO_SIMPLE_LOGIN === 'true' && process.env.NODE_ENV !== 'production';
    const email =
      demo && data.email === 'admin'
        ? process.env.SEED_ADMIN_EMAIL!
        : demo && data.email === 'user1'
          ? process.env.SEED_USER_EMAIL!
          : data.email;
    const user = await db.user.findUnique({ where: { email } });
    const valid = await bcrypt.compare(
      data.password,
      user?.passwordHash || '$2b$12$Rt.K9TjT6D6s32qhYz7X2eJVp7KBuubnj5dfXxO.xPdk8ZPMJz/Ze',
    );
    if (!user || !valid || user.blocked || /^drm-lab-.*@example\.test$/i.test(email)) {
      await audit(null, 'LOGIN_DENIED');
      await loginFailure(req);
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    }
    const token = opaque();
    const deviceToken = /^[A-Za-z0-9_-]{32,64}$/.test(req.cookies?.cn_device || '')
      ? req.cookies.cn_device
      : opaque();
    const deviceKey = { userId: user.id, tokenHash: hash(deviceToken) };
    const known = await db.userDevice.findUnique({ where: { userId_tokenHash: deviceKey } });
    if (known?.revokedAt) throw new UnauthorizedException('Thiết bị đã bị thu hồi.');
    const device = await db.userDevice.upsert({
      where: { userId_tokenHash: deviceKey },
      create: {
        ...deviceKey,
        label: (req.headers['user-agent'] || 'Thiết bị không xác định').slice(0, 160),
      },
      update: { lastSeenAt: new Date() },
    });
    if (!known)
      await securityEvent(
        'NEW_DEVICE',
        'LOW',
        'Đăng nhập từ định danh trình duyệt mới; không phải bằng chứng thiết bị vật lý mới.',
        req,
        user.id,
      );
    res.cookie('cn_device', deviceToken, { ...cookieOptions, maxAge: 365 * 86400000 });
    const session = await db.userSession.create({
      data: {
        tokenHash: hash(token),
        csrf: opaque(),
        userId: user.id,
        deviceId: device.id,
        mfaVerified: user.roleName !== 'ADMIN' && !user.totpSecret,
        expiresAt: new Date(Date.now() + Number(process.env.SESSION_DAYS || 7) * 86400000),
      },
    });
    res.cookie(sessionCookie(req), token, {
      ...cookieOptions,
      maxAge: Number(process.env.SESSION_DAYS || 7) * 86400000,
    });
    await audit(user.id, 'LOGIN_SUCCESS');
    return {
      user: safeUser(user),
      csrf: session.csrf,
      mfaRequired: user.roleName !== 'ADMIN' && !session.mfaVerified,
      mfaEnrollmentRequired: false,
    };
  }
  @Get('me') async me(@Req() req: AuthRequest) {
    const user = await authenticate(req);
    return {
      user: safeUser(user),
      csrf: req.loginSession!.csrf,
      mfaRequired: user.roleName !== 'ADMIN' && !req.loginSession!.mfaVerified,
      mfaEnrollmentRequired: false,
    };
  }
  @Get('mfa/setup') async setupMfa(@Req() req: AuthRequest) {
    const user = await authenticate(req);
    if (user.roleName !== 'ADMIN' || user.totpSecret || req.loginSession!.mfaVerified)
      throw new BadRequestException('MFA đã được thiết lập. Dùng mã trong ứng dụng Authenticator.');
    if (req.loginSession!.createdAt < new Date(Date.now() - 10 * 60000))
      throw new UnauthorizedException('Hãy đăng nhập lại để thiết lập MFA.');
    const pending = await serial(async (tx) => {
      const current = await tx.user.findUniqueOrThrow({ where: { id: user.id } });
      if (current.totpSecret) throw new BadRequestException('MFA đã được thiết lập.');
      if (current.totpPendingSecret) return current.totpPendingSecret;
      const secret = seal(authenticator.generateSecret());
      await tx.user.update({ where: { id: user.id }, data: { totpPendingSecret: secret } });
      return secret;
    });
    return {
      qr: await QRCode.toDataURL(authenticator.keyuri(user.email, 'ComNgon', unseal(pending))),
      issuer: 'ComNgon',
      account: user.email,
    };
  }
  @Post('mfa') async mfa(@Req() req: AuthRequest, @Body() body: unknown) {
    const user = await authenticate(req);
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), body);
    const step = BigInt(Math.floor(Date.now() / 30000));
    const secret = user.totpSecret || (user.roleName === 'ADMIN' ? user.totpPendingSecret : null);
    if (!secret || !authenticator.check(code, unseal(secret))) {
      await securityEvent('MFA_DENIED', 'MEDIUM', 'Mã TOTP bị từ chối.', req);
      throw new UnauthorizedException('Mã xác thực không đúng hoặc đã hết hạn.');
    }
    await serial(async (tx) => {
      const claim = await tx.user.updateMany({
        where: {
          id: user.id,
          totpLastStep: { lt: step },
          totpSecret: user.totpSecret,
          totpPendingSecret: user.totpPendingSecret,
        },
        data: {
          totpLastStep: step,
          ...(!user.totpSecret ? { totpSecret: secret, totpPendingSecret: null } : {}),
        },
      });
      if (!claim.count)
        throw new UnauthorizedException('Mã này đã được sử dụng. Chờ mã tiếp theo.');
      await tx.userSession.update({
        where: { id: req.loginSession!.id },
        data: { mfaVerified: true },
      });
    });
    await audit(user.id, 'MFA_SUCCESS');
    return { ok: true };
  }
  @Post('logout') async logout(@Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    await authenticate(req);
    await db.userSession.update({
      where: { id: req.loginSession!.id },
      data: { revokedAt: new Date() },
    });
    await db.playbackSession.updateMany({
      where: { userId: req.account!.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    res.clearCookie(sessionCookie(req), cookieOptions);
    return { ok: true };
  }
  @Get('sessions') async sessions(@Req() req: AuthRequest) {
    await authenticate(req);
    return db.userSession.findMany({
      where: { userId: req.account!.id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: {
        id: true,
        createdAt: true,
        expiresAt: true,
        mfaVerified: true,
        device: { select: { id: true, label: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
  @Get('devices') async devices(@Req() req: AuthRequest) {
    await authenticate(req);
    return db.userDevice.findMany({
      where: { userId: req.account!.id },
      select: { id: true, label: true, createdAt: true, lastSeenAt: true, revokedAt: true },
      orderBy: { lastSeenAt: 'desc' },
      take: 100,
    });
  }
  @Post('devices/revoke') async revokeDevice(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), body);
    await serial(async (tx) => {
      const device = await tx.userDevice.findFirst({ where: { id, userId: req.account!.id } });
      if (!device) throw new BadRequestException('Không tìm thấy thiết bị.');
      await tx.userDevice.update({ where: { id }, data: { revokedAt: new Date() } });
      await tx.userSession.updateMany({ where: { deviceId: id }, data: { revokedAt: new Date() } });
      await tx.playbackSession.updateMany({
        where: { loginSession: { deviceId: id } },
        data: { revokedAt: new Date() },
      });
    });
    await securityEvent('DEVICE_REVOKED', 'LOW', 'Chủ tài khoản thu hồi thiết bị.', req);
    return { ok: true };
  }
  @Post('mfa/enroll') async enroll(@Req() req: AuthRequest, @Body() body: unknown) {
    const user = await authenticate(req);
    const { password } = parse(z.object({ password: z.string().max(128) }), body);
    if (user.totpSecret || !(await bcrypt.compare(password, user.passwordHash)))
      throw new BadRequestException('Không thể đăng ký MFA; kiểm tra mật khẩu hoặc MFA đã có.');
    const secret = authenticator.generateSecret();
    await db.user.update({ where: { id: user.id }, data: { totpPendingSecret: seal(secret) } });
    return { qr: await QRCode.toDataURL(authenticator.keyuri(user.email, 'ComNgon', secret)) };
  }
  @Post('mfa/confirm') async confirmMfa(@Req() req: AuthRequest, @Body() body: unknown) {
    const user = await authenticate(req);
    const { code } = parse(z.object({ code: z.string().regex(/^\d{6}$/) }), body);
    if (!user.totpPendingSecret || !authenticator.check(code, unseal(user.totpPendingSecret)))
      throw new BadRequestException('Mã xác thực không hợp lệ.');
    await serial(async (tx) => {
      const claimed = await tx.user.updateMany({
        where: { id: user.id, totpSecret: null, totpPendingSecret: user.totpPendingSecret },
        data: {
          totpSecret: user.totpPendingSecret,
          totpPendingSecret: null,
          totpLastStep: BigInt(Math.floor(Date.now() / 30000)),
        },
      });
      if (!claimed.count) throw new BadRequestException('Thiết lập MFA đã thay đổi.');
      await tx.userSession.updateMany({
        where: { userId: user.id, id: { not: req.loginSession!.id } },
        data: { revokedAt: new Date() },
      });
      await tx.playbackSession.updateMany({
        where: { userId: user.id },
        data: { revokedAt: new Date() },
      });
    });
    await audit(user.id, 'MFA_ENROLLED', user.id);
    return { ok: true };
  }
  @Post('sessions/revoke') async revoke(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const { id } = parse(z.object({ id: z.string().uuid() }), body);
    await db.userSession.updateMany({
      where: { id, userId: req.account!.id },
      data: { revokedAt: new Date() },
    });
    await db.playbackSession.updateMany({
      where: { userId: req.account!.id },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
  @Post('profile') async profile(@Req() req: AuthRequest, @Body() body: unknown) {
    await authenticate(req);
    const data = parse(z.object({ name: z.string().trim().min(2).max(80) }), body);
    return safeUser(await db.user.update({ where: { id: req.account!.id }, data }));
  }
  @Post('forgot') async forgot(@Body() body: unknown) {
    const { email } = parse(z.object({ email: z.email().transform((v) => v.toLowerCase()) }), body);
    const user = await db.user.findUnique({ where: { email } });
    if (user) {
      const token = opaque();
      await db.passwordReset.create({
        data: { tokenHash: hash(token), userId: user.id, expiresAt: new Date(Date.now() + 900000) },
      });
      const url = `${process.env.USER_ORIGIN}/reset?token=${token}`;
      if (process.env.SMTP_HOST) {
        await createTransport({
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT || 1025),
          secure: false,
        }).sendMail({
          from: process.env.SMTP_FROM,
          to: email,
          subject: 'Đặt lại mật khẩu ComNgon',
          text: `Liên kết có hiệu lực 15 phút: ${url}`,
        });
      } else if (process.env.NODE_ENV !== 'production') {
        await mkdir('.runtime/mail', { recursive: true });
        await writeFile(`.runtime/mail/${user.id}.txt`, url, { mode: 0o600 });
      } else throw new BadRequestException('Dịch vụ email chưa được cấu hình.');
    }
    return { message: 'Nếu email tồn tại, hướng dẫn đặt lại mật khẩu sẽ được gửi.' };
  }
  @Post('reset') async reset(@Body() body: unknown) {
    const { token, password } = parse(
      z.object({ token: z.string().min(20).max(128), password: z.string().min(10).max(128) }),
      body,
    );
    const passwordHash = await bcrypt.hash(password, 12);
    await serial(async (tx) => {
      const reset = await tx.passwordReset.findUnique({ where: { tokenHash: hash(token) } });
      if (!reset || reset.usedAt || reset.expiresAt <= new Date())
        throw new BadRequestException('Liên kết không hợp lệ hoặc hết hạn.');
      await tx.passwordReset.update({ where: { id: reset.id }, data: { usedAt: new Date() } });
      await tx.user.update({ where: { id: reset.userId }, data: { passwordHash } });
      await tx.userSession.updateMany({
        where: { userId: reset.userId },
        data: { revokedAt: new Date() },
      });
      await tx.playbackSession.updateMany({
        where: { userId: reset.userId },
        data: { revokedAt: new Date() },
      });
    });
    return { ok: true };
  }
}
