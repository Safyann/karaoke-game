import express from 'express';
import type { Response } from 'express';
import { readFile } from 'node:fs/promises';
import { json } from './helpers/http.ts';
import { createHostAccess } from './middlewares/access.ts';
import type { PublicHost } from './middlewares/access.ts';
import {
  handleError,
  notFound,
  setResponseHeaders,
} from './middlewares/http.ts';
import type { RoomNetwork } from './controllers/rooms.ts';
import { createRoomState } from './models/room.ts';
import { readSongUploadLimit } from './models/song-library.ts';
import { createDocsRoutes } from './routes/docs.ts';
import { createGameRoutes } from './routes/games.ts';
import { createLibraryRoutes } from './routes/library.ts';
import { createRoomRoutes } from './routes/rooms.ts';

const assetTypes = new Map([
  ['js', 'text/javascript; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
  ['png', 'image/png'],
]);

async function serveClient(
  response: Response,
  page: 'host' | 'join' | 'login' | 'library' | 'editor',
  {
    canSignOut = false,
    publicGame = false,
    maxSongUploadBytes,
  }: {
    canSignOut?: boolean;
    publicGame?: boolean;
    maxSongUploadBytes?: number;
  } = {},
) {
  const content = await readFile(
    new URL('../dist/index.html', import.meta.url),
    'utf8',
  );
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  const attributes = [`data-page="${page}"`];
  if (canSignOut) {
    attributes.push('data-can-sign-out');
  }
  if (publicGame) {
    attributes.push('data-public-game');
  }
  if (maxSongUploadBytes !== undefined) {
    attributes.push(`data-max-song-upload-bytes="${maxSongUploadBytes}"`);
  }
  response.end(
    content.replace('id="root"', `id="root" ${attributes.join(' ')}`),
  );
}

export function createRequestHandler(
  network: RoomNetwork,
  publicHost?: PublicHost,
) {
  const app = express();
  const roomState = createRoomState();
  const access = createHostAccess(publicHost);
  const roomNetwork = { ...network, publicOrigin: publicHost?.origin };
  const maxSongUploadBytes = readSongUploadLimit(!!publicHost);
  // Публичный адрес всегда HTTPS: если сервер сам работает по HTTP, перед ним прокси.
  app.set('trust proxy', publicHost && network.protocol === 'http' ? 1 : false);
  app.disable('x-powered-by');
  app.enable('case sensitive routing');
  app.enable('strict routing');
  app.use(setResponseHeaders);
  app.use(createDocsRoutes());
  if (publicHost) {
    app.post('/api/host/login', access.login);
    app.post('/api/host/logout', access.logout);
  }
  app.use(createLibraryRoutes(roomNetwork, access, maxSongUploadBytes));
  app.use(createGameRoutes(roomState, access));
  app.use(createRoomRoutes(roomState, roomNetwork, access));

  app.get('/favicon.ico', (_request, response) => response.status(204).end());
  app.get('/', (request, response) => {
    if (access.isHost(request)) {
      return serveClient(response, 'host', { canSignOut: !!publicHost });
    }
    return serveClient(response, publicHost ? 'login' : 'join');
  });
  app.get('/join', (_request, response) =>
    serveClient(response, 'join', { publicGame: !!publicHost }),
  );
  for (const page of ['library', 'editor'] as const) {
    app.get(`/${page}`, (request, response, next) => {
      if (access.isHost(request)) {
        return serveClient(response, page, {
          canSignOut: !!publicHost,
          maxSongUploadBytes:
            page === 'library' ? maxSongUploadBytes : undefined,
        });
      }
      if (publicHost) {
        return response.redirect('/');
      }
      return notFound(request, response, next);
    });
  }
  app.get(/^\/assets\/([\w-]+\.(js|css|png))$/, async (request, response) => {
    const fileName = request.params[0];
    const extension = request.params[1];
    const content = await readFile(
      new URL(`../dist/assets/${fileName}`, import.meta.url),
    ).catch((error) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
      return null;
    });
    if (!content) {
      return json(response, 404, { error: 'Файл не найден.' });
    }
    response.writeHead(200, {
      'Content-Type': assetTypes.get(extension) ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    response.end(content);
  });
  app.use(notFound);
  app.use(handleError);
  return app;
}
