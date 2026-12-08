import 'reflect-metadata';
import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { Module, HttpException } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { socketRateLimit as rateLimit } from './rate-limit';
import express from 'express';
import { ArtworkController } from './artwork.controller';
import { DrmLabController } from './drm-lab.controller';
import { AuthController } from './auth.controller';
import { CatalogController } from './catalog.controller';
import { AccessController } from './access.controller';
import { PlaybackController } from './playback.controller';
import { AdminController } from './admin.controller';
import { SecurityController } from './security.controller';
import { securityEvent } from './security-events';
import { authenticate, AuthRequest } from './context';
import { initStorage } from '../../../packages/config/storage';
@Module({
  controllers: [
    DrmLabController,
    ArtworkController,
    AuthController,
    CatalogController,
    AccessController,
    PlaybackController,
    AdminController,
    SecurityController,
  ],
})
class AppModule {}
async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_SIMPLE_LOGIN === 'true')
    throw new Error('Disable local demo accounts and change their passwords before production.');
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'], bodyParser: false });
  app.setGlobalPrefix('api/v1');
  app
    .getHttpAdapter()
    .getInstance()
    .set('json replacer', (_key: string, value: unknown) =>
      typeof value === 'bigint' ? Number(value) : value,
    );
  app.use(helmet());
  app.use(cookieParser());
  app.use(
    '/api/v1/admin/drm/proof',
    rateLimit({ windowMs: 60000, limit: 6, standardHeaders: 'draft-8', legacyHeaders: false }),
  );
  app.use(
    '/api/v1/admin/drm',
    rateLimit({ windowMs: 60000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }),
  );
  // Reject browser cross-site media embedding. Same-origin reverse proxy remains supported.
  app.use(
    '/api/v1/media',
    rateLimit({ windowMs: 60000, limit: 600, standardHeaders: 'draft-8', legacyHeaders: false }),
  );
  app.use(
    '/api/v1/admin/security',
    rateLimit({
      windowMs: 60000,
      limit: 120,
      skip: (req) => req.method === 'GET',
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  app.use(express.json({ limit: '256kb', type: ['application/json', 'application/octet-stream'] }));
  const origins = (
    process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:3001'
  ).split(',');
  app.enableCors({
    origin: origins,
    credentials: true,
    allowedHeaders: [
      'Content-Type',
      'X-CSRF-Token',
      'X-Playback-Session',
      'X-Media-Token',
      'X-DRM-Lab',
      'Range',
    ],
    exposedHeaders: ['Content-Range', 'Accept-Ranges'],
  });
  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 60000,
      limit: 30,
      skip: (req) => req.method === 'GET',
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { message: 'Thử lại sau một phút.' },
    }),
  );
  app.use(
    '/api/v1/activation-codes/redeem',
    rateLimit({
      windowMs: 60000,
      limit: 15,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { message: 'Quá nhiều lần nhập mã. Thử lại sau.' },
    }),
  );
  app.use('/api/v1', async (req: AuthRequest, res: any, next: any) => {
    try {
      res.set('Cache-Control', 'no-store');
      if (
        req.path.startsWith('/media') &&
        (req.headers['sec-fetch-site'] === 'cross-site' ||
          (req.headers.origin && !origins.includes(req.headers.origin)))
      ) {
        await securityEvent(
          'MEDIA_HOTLINK_DENIED',
          'LOW',
          'Từ chối yêu cầu media khác nguồn.',
          req,
        );
        return res.status(403).json({ message: 'Nguồn truy cập media không hợp lệ.' });
      }
      const mutate = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      if (mutate) {
        if (!req.headers.origin || !origins.includes(req.headers.origin))
          return res.status(403).json({ message: 'Origin không được phép.' });
        const anonymous = ['/auth/login', '/auth/register', '/auth/forgot', '/auth/reset'];
        const route = req.path.replace(/^\/api\/v1/, '');
        if (!anonymous.includes(route)) {
          await authenticate(req, route.startsWith('/admin'));
          if (req.headers['x-csrf-token'] !== req.loginSession!.csrf)
            return res.status(403).json({ message: 'CSRF token không hợp lệ.' });
        }
      }
      if (req.path.startsWith('/admin') || req.path.startsWith('/api/v1/admin'))
        await authenticate(req, true);
      next();
    } catch (e: any) {
      res
        .status(e.getStatus?.() || 500)
        .json({ message: e.getStatus ? e.message : 'Lỗi xử lý yêu cầu.' });
    }
  });
  app.useGlobalFilters({
    catch(error: any, host: any) {
      const res = host.switchToHttp().getResponse();
      if (res.headersSent) return;
      const status =
        error instanceof HttpException
          ? error.getStatus()
          : error.code === 'P2002'
            ? 409
            : error.code === 'P2025'
              ? 404
              : 500;
      const message =
        status === 500
          ? 'Đã xảy ra lỗi hệ thống.'
          : error.code === 'P2002'
            ? 'Dữ liệu đã tồn tại.'
            : error.code === 'P2025'
              ? 'Không tìm thấy dữ liệu.'
              : error.message;
      if (status === 500) console.error('API error', error.name, error.code || 'INTERNAL');
      res.status(status).json({ statusCode: status, message });
    },
  });
  const swagger = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('ComNgon API')
      .setDescription(
        'Cookie session + X-CSRF-Token. Admin requires ADMIN role; enrolled User accounts require TOTP. License: X-Playback-Session; media: X-Media-Token.',
      )
      .setVersion('1.0')
      .addCookieAuth('cn_session')
      .build(),
  );
  SwaggerModule.setup('api/docs', app, swagger);
  await initStorage();
  await app.listen(Number(process.env.PORT || 4000), process.env.HOST || '127.0.0.1');
  console.log(`ComNgon API ready: http://localhost:${process.env.PORT || 4000}/api/docs`);
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
