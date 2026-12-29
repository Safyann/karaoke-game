import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import type {
  IncomingMessage,
  OutgoingHttpHeaders,
  ServerResponse,
} from 'node:http';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { json } from '../helpers/http.ts';
import { maxSongTitleLength } from '../../shared/game/song-clip.ts';
import { songUploadLimitLabel } from '../../shared/game/song-upload.ts';

const libraryPath =
  process.env.KARAOKE_LIBRARY_DIR ??
  fileURLToPath(new URL('../../data/library/', import.meta.url));
const localUploadLimit = 100 * 1024 * 1024;
const publicUploadLimit = 10_000_000;

export function readSongUploadLimit(
  isPublic: boolean,
  configured = process.env.KARAOKE_MAX_SONG_UPLOAD_BYTES,
) {
  if (configured === undefined) {
    return isPublic ? publicUploadLimit : localUploadLimit;
  }
  const bytes = Number(configured);
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > localUploadLimit) {
    throw new Error(
      'KARAOKE_MAX_SONG_UPLOAD_BYTES должен быть целым числом от 1 до 104857600.',
    );
  }
  return bytes;
}
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
export const audioAsset = new RegExp(`^${uuid}\\.[a-z0-9]+$`);
export const songDirectory = new RegExp(`^${uuid}$`);
const mediaTypes = new Map([
  ['.mp3', 'audio/mpeg'],
  ['.wav', 'audio/wav'],
  ['.m4a', 'audio/mp4'],
  ['.aac', 'audio/aac'],
  ['.ogg', 'audio/ogg'],
  ['.opus', 'audio/ogg'],
  ['.flac', 'audio/flac'],
  ['.webm', 'audio/webm'],
]);

const assetKinds = ['track', 'excerpt', 'backing', 'vocal'] as const;
type UploadedFile = Exclude<ReturnType<FormData['getAll']>[number], string>;

interface SongAsset {
  id: string;
  kind: (typeof assetKinds)[number];
  name: string;
  type: string;
}

interface Song {
  id: string;
  title: string;
  artist: string;
  lyrics: string;
  createdAt: string;
  assets: SongAsset[];
}

export class LibraryError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function readUpload(request: IncomingMessage, maxUpload: number) {
  const contentType = request.headers['content-type'];
  if (!contentType?.startsWith('multipart/form-data;')) {
    throw new LibraryError(400, 'Выберите файлы и отправьте форму.');
  }
  if (Number(request.headers['content-length']) > maxUpload) {
    throw new LibraryError(
      413,
      `Запрос на загрузку песни должен занимать до ${songUploadLimitLabel(maxUpload)}.`,
    );
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxUpload) {
      throw new LibraryError(
        413,
        `Запрос на загрузку песни должен занимать до ${songUploadLimitLabel(maxUpload)}.`,
      );
    }
    chunks.push(chunk);
  }
  try {
    return await new Response(Buffer.concat(chunks), {
      headers: { 'Content-Type': contentType },
    }).formData();
  } catch {
    throw new LibraryError(400, 'Загрузка не завершилась. Попробуйте ещё раз.');
  }
}

async function readManifest(id: string): Promise<Song | null> {
  try {
    return JSON.parse(
      await readFile(join(libraryPath, id, 'song.json'), 'utf8'),
    ) as Song;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    if (error instanceof SyntaxError) {
      console.error(`Повреждена карточка песни ${id}: ${error.message}`);
      return null;
    }
    throw error;
  }
}

export function getSong(id: string) {
  return songDirectory.test(id) ? readManifest(id) : null;
}

export async function listSongs() {
  const entries = await readdir(libraryPath, { withFileTypes: true }).catch(
    (error) => {
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    },
  );
  const songs = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && songDirectory.test(entry.name))
      .map((entry) => readManifest(entry.name)),
  );
  return songs
    .filter((song) => song !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveSong(form: FormData) {
  const text = (field: string) => {
    const value = form.get(field);
    return typeof value === 'string' ? value.trim() : '';
  };
  const title = text('title');
  const artist = text('artist');
  const lyrics = text('lyrics');
  if (
    !title ||
    title.length > maxSongTitleLength ||
    artist.length > 120 ||
    lyrics.length > 30000
  ) {
    throw new LibraryError(
      400,
      'Укажите название до 120 символов и текст до 30 000 символов.',
    );
  }
  const uploads: { file: UploadedFile; asset: SongAsset }[] = [];
  for (const kind of assetKinds) {
    const files = form
      .getAll(kind)
      .filter(
        (file): file is UploadedFile =>
          typeof file !== 'string' && file.size > 0,
      );
    if (files.length > (kind === 'excerpt' ? 12 : 1)) {
      throw new LibraryError(
        400,
        'Можно добавить один трек, одну минусовку, один вокальный фрагмент и до 12 отрывков.',
      );
    }
    for (const file of files) {
      const extension = extname(file.name).toLowerCase();
      const type = mediaTypes.get(extension);
      if (!type) {
        throw new LibraryError(
          415,
          `Формат файла «${file.name}» не поддерживается.`,
        );
      }
      const id = `${randomUUID()}${extension}`;
      uploads.push({ file, asset: { id, kind, name: file.name, type } });
    }
  }
  if (!lyrics && uploads.length === 0) {
    throw new LibraryError(400, 'Добавьте аудио или текст песни.');
  }
  const id = randomUUID();
  const song: Song = {
    id,
    title,
    artist,
    lyrics,
    createdAt: new Date().toISOString(),
    assets: uploads.map(({ asset }) => asset),
  };
  await mkdir(libraryPath, { recursive: true });
  const directory = join(libraryPath, id);
  await mkdir(directory);
  try {
    for (const { file, asset } of uploads) {
      await writeFile(join(directory, asset.id), file.stream(), { flag: 'wx' });
    }
    const temporaryManifest = join(directory, 'pending.json');
    await writeFile(temporaryManifest, JSON.stringify(song, null, 2), {
      flag: 'wx',
    });
    await rename(temporaryManifest, join(directory, 'song.json'));
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
  return song;
}

function parseRange(range: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) {
    return null;
  }
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

export async function streamAudio(
  request: IncomingMessage,
  response: ServerResponse,
  songId: string,
  assetId: string,
) {
  const song = await readManifest(songId);
  const asset = song?.assets.find(({ id }) => id === assetId);
  if (!asset) {
    return json(response, 404, { error: 'Аудио не найдено.' });
  }
  const file = join(libraryPath, songId, asset.id);
  const { size } = await stat(file);
  const headers: OutgoingHttpHeaders = {
    'Content-Type': asset.type,
    'Accept-Ranges': 'bytes',
  };
  if (request.headers.range) {
    const range = parseRange(request.headers.range, size);
    if (!range) {
      response.writeHead(416, { 'Content-Range': `bytes */${size}` });
      return response.end();
    }
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`;
    headers['Content-Length'] = range.end - range.start + 1;
    response.writeHead(206, headers);
    return pipeline(createReadStream(file, range), response);
  }
  response.writeHead(200, { ...headers, 'Content-Length': size });
  return pipeline(createReadStream(file), response);
}
