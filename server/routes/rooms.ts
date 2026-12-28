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
import { isHost, requireHost } from '../middlewares/access.ts';
import type { Room, RoomState } from '../models/room.ts';

export function createRoomRoutes(roomState: RoomState, network: RoomNetwork) {
  const routes = Router({ caseSensitive: true, strict: true });
  const { getHost, openRoom, getRoom, getQr } = createRoomController(
    roomState,
    network,
  );

  function withRoom(
    controller: (request: Request, response: Response, room: Room) => unknown,
  ) {
    return (request: Request, response: Response) => {
      const room = roomState.current();
      if (!room || room.code !== request.params[0])
        return roomNotFound(response);
      return controller(request, response, room);
    };
  }

  routes.use(
    '/api/host',
    requireHost('Открой экран ведущего на компьютере с сервером.'),
  );
  routes.get('/api/host', getHost);
  routes.post('/api/host', openRoom);
  routes.get(/^\/api\/rooms\/(\d{6})$/, withRoom(getRoom));
  routes.post(/^\/api\/rooms\/(\d{6})\/join$/, withRoom(joinRoom));
  routes.get(
    /^\/api\/rooms\/(\d{6})\/qr$/,
    withRoom((request, response, room) => {
      if (!isHost(request))
        return json(response, 404, { error: 'Страница не найдена.' });
      return getQr(request, response, room);
    }),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/advance$/,
    withRoom(roundAction('advance')),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/answer$/,
    withRoom(roundAction('answer')),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/volume$/,
    withRoom(roundAction('volume')),
  );
  routes.post(/^\/api\/rooms\/(\d{6})\/theme$/, withRoom(roundAction('theme')));
  routes.post(/^\/api\/rooms\/(\d{6})\/mode$/, withRoom(roundAction('mode')));
  routes.post(
    /^\/api\/rooms\/(\d{6})\/play-audio$/,
    withRoom(roundAction('play-audio')),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/skip-audio$/,
    withRoom(roundAction('skip-audio')),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/(?:score-relay|score-performance)$/,
    withRoom(roundAction('score-performance')),
  );
  routes.post(
    /^\/api\/rooms\/(\d{6})\/review-blitz$/,
    withRoom(roundAction('review-blitz')),
  );
  routes.use('/api/rooms', (_request, response) => roomNotFound(response));
  return routes;
}
