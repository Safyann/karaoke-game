import express from 'express';
import type { Request, Response } from 'express';
import { readFile } from 'node:fs/promises';
import { json } from './helpers/http.ts';
import { requireHost } from './middlewares/access.ts';
import {
  handleError,
  notFound,
  setResponseHeaders,
} from './middlewares/http.ts';
import type { RoomNetwork } from './controllers/rooms.ts';
import { createRoomState } from './models/room.ts';
import { createGameRoutes } from './routes/games.ts';
import { createLibraryRoutes } from './routes/library.ts';
import { createRoomRoutes } from './routes/rooms.ts';

const assetTypes = new Map([
  ['js', 'text/javascript; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
  ['png', 'image/png'],
]);

async function serveClient(_request: Request, response: Response) {
  const content = await readFile(
    new URL('../dist/index.html', import.meta.url),
  );
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(content);
}

export function createRequestHandler(network: RoomNetwork) {
  const app = express();
  const roomState = createRoomState();
  app.disable('x-powered-by');
  app.enable('case sensitive routing');
  app.enable('strict routing');
  app.use(setResponseHeaders);
  app.use(createLibraryRoutes(network.protocol));
  app.use(createGameRoutes(roomState));
  app.use(createRoomRoutes(roomState, network));

  app.get('/favicon.ico', (_request, response) => response.status(204).end());
  app.get(['/', '/join'], serveClient);
  app.get(
    ['/library', '/editor'],
    requireHost('Страница не найдена.', 404),
    serveClient,
  );
  app.get(/^\/assets\/([\w-]+\.(js|css|png))$/, async (request, response) => {
    const fileName = request.params[0];
    const extension = request.params[1];
    const content = await readFile(
      new URL(`../dist/assets/${fileName}`, import.meta.url),
    ).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
      return null;
    });
    if (!content) return json(response, 404, { error: 'Файл не найден.' });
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
