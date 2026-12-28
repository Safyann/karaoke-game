import { raw, Router } from 'express';
import { getGames, writeGame } from '../controllers/games.ts';
import { json } from '../helpers/http.ts';
import type { HostAccess } from '../middlewares/access.ts';
import {
  gameImageTypes,
  maxGameImageBytes,
  readGameImage,
  saveGameImage,
} from '../models/game-images.ts';
import type { RoomState } from '../models/room.ts';

export function createGameRoutes(
  roomState: RoomState,
  { requireHost }: HostAccess,
) {
  const routes = Router({ caseSensitive: true, strict: true });
  const parseImage = raw({
    type: gameImageTypes,
    limit: maxGameImageBytes,
    inflate: false,
  });

  routes.get(
    /^\/api\/game-images\/([a-f0-9]+\.(?:png|jpg|webp))$/,
    async (request, response) => {
      const image = await readGameImage(request.params[0]);
      if (!image) {
        return json(response, 404, { error: 'Картинка не найдена.' });
      }
      response.writeHead(200, {
        'Content-Type': image.type,
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      response.end(image.bytes);
    },
  );
  routes.post(
    '/api/game-images',
    requireHost('Картинки загружает ведущий с компьютера.'),
    (request, response, next) => {
      parseImage(request, response, (error?: { status?: number }) => {
        if (error?.status === 413) {
          return json(response, 413, {
            error: 'Картинка должна быть не больше 4 МБ.',
          });
        }
        if (error) {
          return json(response, 400, {
            error: 'Не удалось прочитать картинку.',
          });
        }
        next();
      });
    },
    async (request, response) => {
      const id = Buffer.isBuffer(request.body)
        ? await saveGameImage(request.body, request.headers['content-type'])
        : null;
      if (!id) {
        return json(response, 400, {
          error: 'Выберите картинку в PNG, JPEG или WebP.',
        });
      }
      return json(response, 201, { id });
    },
  );

  routes.use(
    '/api/games',
    requireHost('Редактор доступен с компьютера ведущего.'),
  );
  routes.get('/api/games', getGames);
  routes.post('/api/games', (request, response) =>
    writeGame(request, response, roomState),
  );
  routes.put(/^\/api\/games\/([a-f0-9-]+)$/, (request, response) =>
    writeGame(request, response, roomState, request.params[0]),
  );
  routes.use('/api/games', (_request, response) =>
    json(response, 404, { error: 'Игра не найдена.' }),
  );
  return routes;
}
