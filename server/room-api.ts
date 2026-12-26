import type { IncomingMessage, ServerResponse } from 'node:http';
import QRCode from 'qrcode';
import { defaultTheme, describePresets } from '../game-themes.ts';
import { listGameOptions, loadPresets, readGame } from '../game-library.ts';
import { json, readJson } from './http.ts';
import { playerView, roomView, setRoomTheme } from './room.ts';
import type { Room, RoomState } from './room.ts';

export interface RoomNetwork {
  protocol: 'http' | 'https';
  networkAddresses: { name: string; address: string }[];
  preferredAddress?: { name: string; address: string };
  listeningPort: () => number;
}

async function joinRoom(
  request: IncomingMessage,
  response: ServerResponse,
  room: Room,
) {
  let data;
  try {
    data = await readJson(request);
  } catch {
    return json(response, 400, { error: 'Проверь имя и попробуй снова.' });
  }
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (
    !name ||
    name.length > 24 ||
    /\p{Cc}/u.test(name) ||
    typeof data.playerId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(data.playerId)
  ) {
    return json(response, 400, {
      error: 'Введи имя длиной от 1 до 24 символов.',
    });
  }
  const existingPlayer = room.players.get(data.playerId);
  if (existingPlayer) return json(response, 200, { player: existingPlayer });
  if (room.players.size >= 32)
    return json(response, 409, { error: 'Комната заполнена.' });
  const player = { number: room.players.size + 1, name, score: 0 };
  room.players.set(data.playerId, player);
  return json(response, 201, { player });
}

export async function handleRoom(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  isHost: boolean,
  roomState: RoomState,
  { protocol, networkAddresses, preferredAddress, listeningPort }: RoomNetwork,
) {
  const { pathname, searchParams } = url;
  if (pathname === '/api/host') {
    if (!isHost)
      return json(response, 403, {
        error: 'Открой экран ведущего на компьютере с сервером.',
      });
    if (request.method === 'GET') {
      const room = roomState.current();
      const presets = await loadPresets();
      return json(response, 200, {
        room: room ? roomView(room) : null,
        networkAddresses,
        preferredAddress: preferredAddress?.address,
        port: listeningPort(),
        protocol,
        themes: await listGameOptions(presets),
        presets: describePresets(presets),
      });
    }
    if (
      request.method === 'POST' &&
      request.headers['content-type'] === 'application/json'
    ) {
      let data;
      try {
        data = await readJson(request);
      } catch {
        return json(response, 400, { error: 'Не удалось создать комнату.' });
      }
      let room = roomState.current();
      if (!room) {
        const theme =
          data.presetId === undefined
            ? defaultTheme
            : typeof data.presetId === 'string'
              ? (await loadPresets()).find(({ id }) => id === data.presetId)
              : undefined;
        if (!theme)
          return json(response, 404, { error: 'Готовый сценарий не найден.' });
        room = roomState.open(theme);
      }
      return json(response, 200, roomView(room));
    }
  }

  const match =
    /^\/api\/rooms\/(\d{6})(?:\/(join|qr|advance|answer|theme|play-audio|skip-audio))?$/.exec(
      pathname,
    );
  const currentRoom = roomState.current();
  if (!match || !currentRoom || match[1] !== currentRoom.code) {
    return json(response, 404, {
      error: 'Комната не найдена. Проверь код на общем экране.',
    });
  }
  const action = match[2];
  const playerHeader = request.headers['x-player-id'];
  const playerId = typeof playerHeader === 'string' ? playerHeader : undefined;
  if (request.method === 'GET' && !action) {
    const player = playerId ? currentRoom.players.get(playerId) : undefined;
    if (playerId && player)
      return json(response, 200, playerView(currentRoom, playerId, player));
    if (playerId)
      return json(response, 403, { error: 'Войдите в комнату снова.' });
    return json(
      response,
      200,
      isHost ? roomView(currentRoom) : { code: currentRoom.code },
    );
  }
  if (request.method === 'POST' && action === 'join') {
    return joinRoom(request, response, currentRoom);
  }
  if (
    request.method === 'POST' &&
    (action === 'advance' ||
      action === 'answer' ||
      action === 'theme' ||
      action === 'play-audio' ||
      action === 'skip-audio')
  ) {
    const player = playerId ? currentRoom.players.get(playerId) : undefined;
    if (action === 'answer' ? !player : !isHost) {
      return json(response, 403, { error: 'Действие недоступно.' });
    }
    let data;
    try {
      data = await readJson(request);
    } catch {
      return json(response, 400, { error: 'Попробуйте ещё раз.' });
    }
    if (action === 'theme') {
      const theme =
        typeof data.themeId === 'string'
          ? ((await loadPresets()).find(({ id }) => id === data.themeId) ??
            (await readGame(data.themeId)))
          : undefined;
      if (!theme) return json(response, 400, { error: 'Эта игра недоступна.' });
      const { phase } = currentRoom.round.view();
      if (phase !== 'waiting' && phase !== 'finished') {
        return json(response, 409, {
          error: 'Завершите раунд перед сменой игры.',
        });
      }
      if (theme.id !== currentRoom.theme.id || phase === 'finished')
        setRoomTheme(currentRoom, theme);
      return json(response, 200, roomView(currentRoom));
    }
    if (data.roundId !== currentRoom.round.id) {
      return json(response, 409, { error: 'Игра уже изменилась.' });
    }
    if (action === 'play-audio' || action === 'skip-audio') {
      const handled =
        typeof data.question === 'number' &&
        (action === 'play-audio'
          ? currentRoom.round.startAudio(
              data.question,
              typeof data.step === 'number' ? data.step : undefined,
            )
          : currentRoom.round.skipAudio(data.question));
      if (!handled)
        return json(response, 409, { error: 'Это аудиозадание уже закрыто.' });
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'advance') {
      if (
        (data.phase !== 'waiting' && data.phase !== 'revealed') ||
        typeof data.question !== 'number' ||
        !currentRoom.round.advance(data.phase, data.question)
      ) {
        return json(response, 409, { error: 'Задание уже изменилось.' });
      }
      return json(response, 200, roomView(currentRoom));
    }
    const answer = typeof data.answer === 'string' ? data.answer.trim() : '';
    const selectedWord =
      typeof data.selectedWord === 'number' ? data.selectedWord : undefined;
    const isSubstitution =
      currentRoom.round.view().kind === 'word-substitution';
    if (isSubstitution && !Number.isInteger(selectedWord)) {
      return json(response, 400, {
        error: 'Сначала отметь подменённое слово.',
      });
    }
    if ((!isSubstitution && !answer) || answer.length > 80) {
      return json(response, 400, {
        error: 'Введи ответ длиной от 1 до 80 символов.',
      });
    }
    if (
      !playerId ||
      !player ||
      typeof data.question !== 'number' ||
      !currentRoom.round.submit(playerId, data.question, answer, selectedWord)
    ) {
      return json(response, 409, {
        error: 'Приём ответов на это задание закрыт.',
      });
    }
    return json(response, 200, playerView(currentRoom, playerId, player));
  }
  if (request.method === 'GET' && action === 'qr' && isHost) {
    const address = searchParams.get('address');
    if (!networkAddresses.some((network) => network.address === address)) {
      return json(response, 400, { error: 'Выбери сетевой адрес компьютера.' });
    }
    const url = `${protocol}://${address}:${listeningPort()}/join?room=${currentRoom.code}`;
    const image = await QRCode.toBuffer(url, {
      width: 512,
      margin: 4,
      errorCorrectionLevel: 'M',
    });
    response.writeHead(200, { 'Content-Type': 'image/png' });
    return response.end(image);
  }
  return json(response, 404, { error: 'Страница не найдена.' });
}
