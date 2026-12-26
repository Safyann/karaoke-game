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
import { festiveSongs } from './public-domain-songs.ts';

const libraryPath =
  process.env.KARAOKE_LIBRARY_DIR ??
  fileURLToPath(new URL('./data/library/', import.meta.url));
const maxUpload = 100 * 1024 * 1024;
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const songDirectory = new RegExp(`^${uuid}$`);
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

const assetKinds = ['track', 'excerpt', 'backing'] as const;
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

interface LibraryRoute {
  pathname: string;
  isHost: boolean;
  protocol: 'http' | 'https';
}

class LibraryError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(value));
}

async function readUpload(request: IncomingMessage) {
  const contentType = request.headers['content-type'];
  if (!contentType?.startsWith('multipart/form-data;')) {
    throw new LibraryError(400, 'Выберите файлы и отправьте форму.');
  }
  if (Number(request.headers['content-length']) > maxUpload) {
    throw new LibraryError(
      413,
      'Материалы одной песни должны занимать до 100 МБ.',
    );
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxUpload)
      throw new LibraryError(
        413,
        'Материалы одной песни должны занимать до 100 МБ.',
      );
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
  const builtIn = festiveSongs.find((song) => song.id === id);
  if (builtIn) return builtIn;
  try {
    return JSON.parse(
      await readFile(join(libraryPath, id, 'song.json'), 'utf8'),
    ) as Song;
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
      return null;
    throw error;
  }
}

export function getSong(id: string) {
  return songDirectory.test(id) ? readManifest(id) : null;
}

async function listSongs() {
  const entries = await readdir(libraryPath, { withFileTypes: true }).catch(
    (error) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    },
  );
  const songs = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory() && songDirectory.test(entry.name))
      .map((entry) => readManifest(entry.name)),
  );
  return [...songs, ...festiveSongs]
    .filter((song) => song !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function saveSong(form: FormData) {
  const text = (field: string) => {
    const value = form.get(field);
    return typeof value === 'string' ? value.trim() : '';
  };
  const title = text('title');
  const artist = text('artist');
  const lyrics = text('lyrics');
  if (
    !title ||
    title.length > 120 ||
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
        'Можно добавить один трек, одну минусовку и до 12 отрывков.',
      );
    }
    for (const file of files) {
      const extension = extname(file.name).toLowerCase();
      const type = mediaTypes.get(extension);
      if (!type)
        throw new LibraryError(
          415,
          `Формат файла «${file.name}» не поддерживается.`,
        );
      const id = `${randomUUID()}${extension}`;
      uploads.push({ file, asset: { id, kind, name: file.name, type } });
    }
  }
  if (!lyrics && uploads.length === 0)
    throw new LibraryError(400, 'Добавьте аудио или текст песни.');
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
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return start <= end ? { start, end } : null;
}

async function streamAudio(
  request: IncomingMessage,
  response: ServerResponse,
  songId: string,
  assetId: string,
) {
  const song = await readManifest(songId);
  const asset = song?.assets.find(({ id }) => id === assetId);
  if (!asset) return json(response, 404, { error: 'Аудио не найдено.' });
  const builtIn = festiveSongs.some(({ id }) => id === songId);
  const file = builtIn
    ? fileURLToPath(new URL(`./music/${asset.name}`, import.meta.url))
    : join(libraryPath, songId, asset.id);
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

export async function handleLibrary(
  request: IncomingMessage,
  response: ServerResponse,
  { pathname, isHost, protocol }: LibraryRoute,
) {
  if (!isHost)
    return json(response, 403, {
      error: 'Фонотека доступна с компьютера ведущего.',
    });
  try {
    if (pathname === '/api/library' && request.method === 'GET')
      return json(response, 200, await listSongs());
    if (pathname === '/api/library' && request.method === 'POST') {
      if (request.headers.origin !== `${protocol}://${request.headers.host}`) {
        return json(response, 403, {
          error: 'Откройте форму загрузки из фонотеки.',
        });
      }
      return json(response, 201, await saveSong(await readUpload(request)));
    }
    const match = new RegExp(
      `^/api/library/(${uuid})/(${uuid}\\.[a-z0-9]+)$`,
    ).exec(pathname);
    if (request.method === 'GET' && match) {
      return await streamAudio(request, response, match[1], match[2]);
    }
    return json(response, 404, { error: 'Страница не найдена.' });
  } catch (error) {
    if (error instanceof LibraryError)
      return json(response, error.status, { error: error.message });
    if (response.destroyed) return;
    throw error;
  }
}
