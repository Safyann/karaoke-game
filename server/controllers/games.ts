import type { Request, Response } from 'express';
import {
  GameValidationError,
  listCustomGames,
  loadPresets,
  saveGame,
  validateGame,
} from '../models/game-library.ts';
import { json, readJson } from '../helpers/http.ts';
import type { RoomState } from '../models/room.ts';
export async function getGames(_request: Request, response: Response) {
  const custom = await listCustomGames();
  return json(response, 200, {
    presets: await loadPresets(custom),
    custom,
  });
}

export async function writeGame(
  request: Request,
  response: Response,
  roomState: RoomState,
  id?: string,
) {
  let data;
  try {
    data = await readJson(request, 256 * 1024);
  } catch {
    return json(response, 400, {
      error: 'Не удалось прочитать игру. Проверьте поля и попробуйте снова.',
    });
  }
  if (
    id &&
    (typeof data.revision !== 'number' || !Number.isInteger(data.revision))
  ) {
    return json(response, 400, { error: 'Откройте сохранённую игру заново.' });
  }
  try {
    const game = await saveGame(
      await validateGame(data),
      id ? { id, revision: Number(data.revision) } : undefined,
    );
    if (!game) {
      return json(response, 409, {
        error: 'Игра уже изменилась в другой вкладке. Откройте её заново.',
      });
    }
    roomState.refreshTheme(game);
    return json(response, id ? 200 : 201, game);
  } catch (error) {
    if (error instanceof GameValidationError) {
      return json(response, 400, { error: error.message });
    }
    throw error;
  }
}
