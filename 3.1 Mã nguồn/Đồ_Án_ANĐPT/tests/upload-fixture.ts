import { readFile } from 'node:fs/promises';
export async function largeVideoFixture() {
  const original = await readFile('.runtime/demo/comngon-12s.mp4');
  // ISO BMFF free box grows file size without increasing playback duration.
  const padding = Buffer.alloc(12 * 1024 * 1024);
  padding.writeUInt32BE(padding.length, 0);
  padding.write('free', 4);
  return Buffer.concat([original, padding]);
}
