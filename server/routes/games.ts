import { Router } from 'express';
import { getGames, writeGame } from '../controllers/games.ts';
import { json } from '../helpers/http.ts';
import { requireHost } from '../middlewares/access.ts';
import type { RoomState } from '../models/room.ts';

export function createGameRoutes(roomState: RoomState) {
  const routes = Router({ caseSensitive: true, strict: true });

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
