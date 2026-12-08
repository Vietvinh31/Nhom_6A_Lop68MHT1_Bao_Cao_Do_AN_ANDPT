import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { mkdir, readFile, writeFile, stat, copyFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { resolve, dirname } from 'node:path';
const root = resolve(process.env.STORAGE_ROOT || '.runtime/storage');
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  region: process.env.S3_REGION || 'us-east-1',
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || '',
    secretAccessKey: process.env.S3_SECRET_KEY || '',
  },
});
const Bucket = process.env.S3_BUCKET || 'comngon-private';
export function localPath(key: string) {
  if (!/^[a-zA-Z0-9_./-]+$/.test(key) || key.includes('..') || key.startsWith('/'))
    throw new Error('Invalid storage path');
  return resolve(root, key);
}
export async function initStorage() {
  if (process.env.STORAGE_DRIVER === 's3') {
    try {
      await s3.send(new HeadBucketCommand({ Bucket }));
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket }));
    }
  } else await mkdir(root, { recursive: true });
}
export async function putObject(
  key: string,
  data: Buffer,
  contentType = 'application/octet-stream',
) {
  localPath(key);
  if (process.env.STORAGE_DRIVER === 's3') {
    await s3.send(new PutObjectCommand({ Bucket, Key: key, Body: data, ContentType: contentType }));
  } else {
    const path = localPath(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
  }
}
export async function getObject(key: string) {
  localPath(key);
  if (process.env.STORAGE_DRIVER === 's3') {
    const obj = await s3.send(new GetObjectCommand({ Bucket, Key: key }));
    return Buffer.from(await obj.Body!.transformToByteArray());
  }
  return readFile(localPath(key));
}
export async function importObject(key: string, path: string) {
  const destination = localPath(key);
  const { size } = await stat(path);
  if (process.env.STORAGE_DRIVER === 's3') {
    const body = createReadStream(path);
    try {
      await s3.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body: body,
          ContentLength: size,
          ContentType: 'application/octet-stream',
        }),
      );
    } finally {
      body.destroy();
    }
  } else {
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(path, destination);
  }
  return size;
}
