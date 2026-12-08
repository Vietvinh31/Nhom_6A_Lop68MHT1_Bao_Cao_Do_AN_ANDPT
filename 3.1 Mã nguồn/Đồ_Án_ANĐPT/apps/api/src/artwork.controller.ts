import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { authenticate, AuthRequest, audit } from './context';
import { getObject, putObject } from '../../../packages/config/storage';
@Controller()
export class ArtworkController {
  @Post('admin/artwork')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  async upload(@Req() req: AuthRequest, @UploadedFile() file: Express.Multer.File) {
    await authenticate(req, true);
    if (!file?.buffer?.length)
      throw new BadRequestException('Chọn ảnh JPG, PNG hoặc WebP, tối đa 5 MB.');
    let output: Buffer;
    try {
      const decoded = sharp(file.buffer, { limitInputPixels: 25000000, failOn: 'warning' });
      const info = await decoded.metadata();
      if (
        !['jpeg', 'png', 'webp'].includes(info.format || '') ||
        (info.pages || 1) > 1 ||
        !info.width ||
        !info.height
      )
        throw new Error('INVALID_IMAGE');
      output = await decoded
        .rotate()
        .resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw new BadRequestException(
        'Ảnh không hợp lệ. Dùng JPG, PNG hoặc WebP tĩnh, tối đa 25 triệu điểm ảnh.',
      );
    }
    const name = randomUUID() + '.webp';
    await putObject('artwork/' + name, output, 'image/webp');
    await audit(req.account!.id, 'ARTWORK_UPLOADED', name);
    return { url: '/api/v1/artwork/' + name };
  }
  @Get('artwork/:name')
  async image(@Param('name') name: string, @Res() res: Response) {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.webp$/.test(name))
      throw new NotFoundException();
    const data = await getObject('artwork/' + name).catch(() => null);
    if (!data) throw new NotFoundException();
    res
      .set({
        'Content-Type': 'image/webp',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=86400',
      })
      .send(data);
  }
}
