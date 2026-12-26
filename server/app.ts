import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { handleLibrary } from '../song-library.ts';
import { handleGames } from './game-api.ts';
import { json } from './http.ts';
import { createRoomState } from './room.ts';
import { handleRoom } from './room-api.ts';
import type { RoomNetwork } from './room-api.ts';

export function createRequestHandler(network: RoomNetwork) {
  const roomState = createRoomState();

  async function handle(request: IncomingMessage, response: ServerResponse) {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const { pathname } = url;
    const isHost =
      request.socket.remoteAddress === '127.0.0.1' &&
      /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host ?? '');
    if (request.method === 'GET' && pathname === '/favicon.ico') {
      response.writeHead(204);
      return response.end();
    }
    if (pathname === '/api/library' || pathname.startsWith('/api/library/')) {
      return handleLibrary(request, response, {
        pathname,
        isHost,
        protocol: network.protocol,
      });
    }
    if (pathname === '/api/games' || pathname.startsWith('/api/games/')) {
      return handleGames(request, response, pathname, isHost, roomState);
    }
    if (
      request.method === 'GET' &&
      (pathname === '/' ||
        pathname === '/join' ||
        (isHost && (pathname === '/library' || pathname === '/editor')))
    ) {
      const content = await readFile(
        new URL('../dist/index.html', import.meta.url),
      );
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return response.end(content);
    }
    const asset = /^\/assets\/([\w-]+\.(js|css))$/.exec(pathname);
    if (request.method === 'GET' && asset) {
      const content = await readFile(
        new URL(`../dist/assets/${asset[1]}`, import.meta.url),
      ).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      if (!content) return json(response, 404, { error: 'Файл не найден.' });
      const type = asset[2] === 'js' ? 'text/javascript' : 'text/css';
      response.writeHead(200, {
        'Content-Type': `${type}; charset=utf-8`,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      return response.end(content);
    }
    return handleRoom(request, response, url, isHost, roomState, network);
  }

  function serve(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    handle(request, response).catch((error) => {
      console.error(error);
      if (response.headersSent) return response.destroy();
      return json(response, 500, {
        error: 'Ошибка сервера. Попробуй ещё раз.',
      });
    });
  }
  return serve;
}
