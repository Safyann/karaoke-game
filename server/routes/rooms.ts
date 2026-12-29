import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  createRoomController,
  joinRoom,
  roomNotFound,
  roundAction,
} from '../controllers/rooms.ts';
import type { RoomNetwork } from '../controllers/rooms.ts';
import { json } from '../helpers/http.ts';
import type { HostAccess } from '../middlewares/access.ts';
import type { Room, RoomState } from '../models/room.ts';

export function createRoomRoutes(
  roomState: RoomState,
  network: RoomNetwork,
  access: HostAccess,
) {
  const routes = Router({ caseSensitive: true, strict: true });
  const { isHost, requireHost } = access;
  const { getHost, openRoom, closeRoom, getRoom, getQr } = createRoomController(
    roomState,
    network,
    access,
  );

  function withRoom(
    controller: (request: Request, response: Response, room: Room) => unknown,
  ) {
    return (request: Request, response: Response) => {
      const room = roomState.current();
      if (!room || room.code !== request.params[0]) {
        return roomNotFound(response);
      }
      return controller(request, response, room);
    };
  }

  routes.use(
    '/api/host',
    requireHost('Открой экран ведущего на компьютере с сервером.'),
  );
  routes.get('/api/host', getHost);
  routes.post('/api/host', openRoom);
  const requireHostRoom = requireHost('Войдите как ведущий.', 401);
  routes.get(
    /^\/api\/rooms\/(\d{6})$/,
    (request, response, next) => {
      if (request.query.view === 'host') {
        return requireHostRoom(request, response, next);
      }
      next();
    },
    withRoom(getRoom),
  );
  routes.post(/^\/api\/rooms\/(\d{6})\/join$/, withRoom(joinRoom));
  routes.get(
    /^\/api\/rooms\/(\d{6})\/qr$/,
    withRoom((request, response, room) => {
      if (!isHost(request)) {
        return json(response, 404, { error: 'Страница не найдена.' });
      }
      return getQr(request, response, room);
    }),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/advance$/,
    withRoom(roundAction('advance', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/karaoke-transcript$/,
    withRoom(roundAction('karaoke-transcript', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/finish$/,
    withRoom(roundAction('finish', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/answer$/,
    withRoom(roundAction('answer', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/volume$/,
    withRoom(roundAction('volume', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/theme$/,
    withRoom(roundAction('theme', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/mode$/,
    withRoom(roundAction('mode', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/remove-player$/,
    withRoom(roundAction('remove-player', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/close$/,
    requireHost('Действие недоступно.'),
    withRoom(closeRoom),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/play-audio$/,
    withRoom(roundAction('play-audio', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/skip-audio$/,
    withRoom(roundAction('skip-audio', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/(?:score-relay|score-performance)$/,
    withRoom(roundAction('score-performance', access)),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/review-blitz$/,
    withRoom(roundAction('review-blitz', access)),
  );
  // Ручная оценка ответа: «Засчитать» или «Отклонить» вместо сверки строк.
  routes.post(
    /^\/api\/rooms\/(\d{6})\/judge$/,
    withRoom(roundAction('judge', access)),
  );
  routes.use('/api/rooms', (_request, response) => roomNotFound(response));
  return routes;
}
