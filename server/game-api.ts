import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  GameValidationError,
  listCustomGames,
  loadPresets,
  saveGame,
  validateGame,
} from '../game-library.ts';
import { json, readJson } from './http.ts';
import type { RoomState } from './room.ts';
export async function handleGames(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  isHost: boolean,
  roomState: RoomState,
) {
  if (!isHost)
    return json(response, 403, {
      error: 'Редактор доступен с компьютера ведущего.',
    });
  if (pathname === '/api/games' && request.method === 'GET') {
    return json(response, 200, {
      presets: await loadPresets(),
      custom: await listCustomGames(),
    });
  }
  const edit =
    request.method === 'PUT'
      ? /^\/api\/games\/([a-f0-9-]+)$/.exec(pathname)
      : null;
  if (!edit && !(pathname === '/api/games' && request.method === 'POST')) {
    return json(response, 404, { error: 'Игра не найдена.' });
  }
  let data;
  try {
    data = await readJson(request, 96 * 1024);
  } catch {
    return json(response, 400, {
      error: 'Не удалось прочитать игру. Проверьте поля и попробуйте снова.',
    });
  }
  if (
    edit &&
    (typeof data.revision !== 'number' || !Number.isInteger(data.revision))
  ) {
    return json(response, 400, { error: 'Откройте сохранённую игру заново.' });
  }
  try {
    const game = await saveGame(
      await validateGame(data),
      edit ? { id: edit[1], revision: Number(data.revision) } : undefined,
    );
    if (!game)
      return json(response, 409, {
        error: 'Игра уже изменилась в другой вкладке. Откройте её заново.',
      });
    roomState.refreshTheme(game);
    return json(response, edit ? 200 : 201, game);
  } catch (error) {
    if (error instanceof GameValidationError)
      return json(response, 400, { error: error.message });
    throw error;
  }
}
