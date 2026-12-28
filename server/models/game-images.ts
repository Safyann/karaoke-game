import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const storage =
  process.env.KARAOKE_GAME_IMAGES_DIR ??
  fileURLToPath(new URL('../../data/game-images/', import.meta.url));

export const gameImageTypes = ['image/png', 'image/jpeg', 'image/webp'];
export const maxGameImageBytes = 4 * 1024 * 1024;
const extensions = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
]);

function isMissing(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    return 'image/png';
  }
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) {
    return 'image/jpeg';
  }
  if (
    bytes.toString('ascii', 0, 4) === 'RIFF' &&
    bytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return undefined;
}

export async function hasGameImage(id: string) {
  if (!/^[a-f0-9]{64}\.(?:png|jpg|webp)$/u.test(id)) {
    return false;
  }
  try {
    return (await stat(join(storage, id))).isFile();
  } catch (error) {
    if (isMissing(error)) {
      return false;
    }
    throw error;
  }
}

export async function readGameImage(id: string) {
  if (!(await hasGameImage(id))) {
    return null;
  }
  try {
    const bytes = await readFile(join(storage, id));
    const type = imageType(bytes);
    return type ? { bytes, type } : null;
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    throw error;
  }
}

export async function saveGameImage(bytes: Buffer, type?: string) {
  const detected = imageType(bytes);
  const declared = type?.split(';', 1)[0].trim().toLowerCase();
  if (
    !detected ||
    (declared && declared !== detected) ||
    bytes.length > maxGameImageBytes
  ) {
    return null;
  }
  const id = `${createHash('sha256').update(bytes).digest('hex')}.${extensions.get(detected)}`;
  if (await hasGameImage(id)) {
    return id;
  }
  await mkdir(storage, { recursive: true });
  const temporary = join(storage, `${randomUUID()}.tmp`);
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, join(storage, id));
  } finally {
    await rm(temporary, { force: true });
  }
  return id;
}
