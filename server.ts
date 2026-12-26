import { randomInt } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import QRCode from 'qrcode';
import { createVoiceRound } from './voice-round.ts';
import type { Player } from './voice-round.ts';
import { handleLibrary } from './song-library.ts';
import {
  defaultTheme,
  findTheme,
  gamePresets,
  isAudioQuestion,
  quickStartPresets,
} from './game-themes.ts';
import type { GameTheme } from './game-themes.ts';
import {
  GameValidationError,
  listCustomGames,
  listGameOptions,
  readGame,
  saveGame,
  validateGame,
} from './game-library.ts';

interface Room {
  code: string;
  players: Map<string, Player>;
  theme: GameTheme;
  round: ReturnType<typeof createVoiceRound>;
}

const port = Number(process.env.PORT ?? 3000);
const { HTTPS_CERT_FILE: certFile, HTTPS_KEY_FILE: keyFile } = process.env;
if (Boolean(certFile) !== Boolean(keyFile))
  throw new Error('Укажите оба файла HTTPS.');
const protocol = certFile ? 'https' : 'http';
const networkAddresses = Object.entries(networkInterfaces()).flatMap(
  ([name, addresses]) =>
    (addresses ?? [])
      .filter(
        ({ family, internal, address }) =>
          family === 'IPv4' && !internal && !address.startsWith('169.254.'),
      )
      .map(({ address }) => ({ name, address })),
);
const preferredAddress =
  networkAddresses.find(({ name }) =>
    /wi-?fi|wireless|беспровод/i.test(name),
  ) ?? networkAddresses[0];
let room: Room | undefined;

function json(response: ServerResponse, status: number, data: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(data));
}

function roomView(room: Room) {
  const round = room.round.view();
  const question = room.theme.questions[round.question - 1];
  const audioUrl =
    (round.phase === 'audio-ready' || round.phase === 'answering') &&
    isAudioQuestion(question?.kind) &&
    question?.songId &&
    question.audioAssetId
      ? `/api/library/${question.songId}/${question.audioAssetId}`
      : undefined;
  return {
    code: room.code,
    players: [...room.players.values()],
    round,
    audioUrl,
    themeId: room.theme.id,
  };
}

function playerView(room: Room, playerId: string, player: Player) {
  const round = room.round.view(playerId);
  return {
    player,
    round,
    players: [...room.players.values()],
    themeTitle: room.theme.title,
  };
}

async function readJson(
  request: IncomingMessage,
  maxBytes = 2048,
): Promise<Record<string, unknown>> {
  if (request.headers['content-type'] !== 'application/json') {
    throw new Error('Ожидается JSON.');
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Слишком длинный запрос.');
    chunks.push(chunk);
  }
  const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Проверь данные и попробуй снова.');
  }
  return data as Record<string, unknown>;
}

function setRoomTheme(room: Room, theme: GameTheme) {
  room.theme = theme;
  for (const player of room.players.values()) player.score = 0;
  room.round = createVoiceRound(
    room.players,
    theme.questions,
    Date.now,
    theme.durationSeconds,
  );
}

async function handleGames(
  request: IncomingMessage,
  response: ServerResponse,
  pathname: string,
  isHost: boolean,
) {
  if (!isHost)
    return json(response, 403, {
      error: 'Редактор доступен с компьютера ведущего.',
    });
  if (pathname === '/api/games' && request.method === 'GET') {
    return json(response, 200, {
      presets: gamePresets,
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
    if (room?.theme.id === game.id && room.round.view().phase === 'waiting')
      setRoomTheme(room, game);
    return json(response, edit ? 200 : 201, game);
  } catch (error) {
    if (error instanceof GameValidationError)
      return json(response, 400, { error: error.message });
    throw error;
  }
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

async function handle(request: IncomingMessage, response: ServerResponse) {
  const { pathname, searchParams } = new URL(
    request.url ?? '/',
    'http://localhost',
  );
  const isHost =
    request.socket.remoteAddress === '127.0.0.1' &&
    /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(request.headers.host ?? '');
  if (request.method === 'GET' && pathname === '/favicon.ico') {
    response.writeHead(204);
    return response.end();
  }
  if (pathname === '/api/library' || pathname.startsWith('/api/library/')) {
    return handleLibrary(request, response, { pathname, isHost, protocol });
  }
  if (pathname === '/api/games' || pathname.startsWith('/api/games/')) {
    return handleGames(request, response, pathname, isHost);
  }
  if (
    request.method === 'GET' &&
    (pathname === '/' ||
      pathname === '/join' ||
      (isHost && (pathname === '/library' || pathname === '/editor')))
  ) {
    const content = await readFile(
      new URL('./dist/index.html', import.meta.url),
    );
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return response.end(content);
  }
  const asset = /^\/assets\/([\w-]+\.(js|css))$/.exec(pathname);
  if (request.method === 'GET' && asset) {
    const content = await readFile(
      new URL(`./dist/assets/${asset[1]}`, import.meta.url),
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

  if (pathname === '/api/host') {
    if (!isHost)
      return json(response, 403, {
        error: 'Открой экран ведущего на компьютере с сервером.',
      });
    if (request.method === 'GET') {
      return json(response, 200, {
        room: room ? roomView(room) : null,
        networkAddresses,
        preferredAddress: preferredAddress?.address,
        port: listeningPort(),
        protocol,
        themes: await listGameOptions(),
        presets: quickStartPresets,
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
      if (!room) {
        const theme =
          data.presetId === undefined
            ? defaultTheme
            : typeof data.presetId === 'string'
              ? findTheme(data.presetId)
              : undefined;
        if (!theme)
          return json(response, 404, { error: 'Готовый сценарий не найден.' });
        const players = new Map<string, Player>();
        room = {
          code: String(randomInt(100000, 1000000)),
          players,
          theme,
          round: createVoiceRound(
            players,
            theme.questions,
            Date.now,
            theme.durationSeconds,
          ),
        };
      }
      return json(response, 200, roomView(room));
    }
  }

  const match =
    /^\/api\/rooms\/(\d{6})(?:\/(join|qr|advance|answer|theme|play-audio|skip-audio))?$/.exec(
      pathname,
    );
  const currentRoom = room;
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
          ? (findTheme(data.themeId) ?? (await readGame(data.themeId)))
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
    return json(response, 500, { error: 'Ошибка сервера. Попробуй ещё раз.' });
  });
}

const serverOptions = { requestTimeout: 120000, headersTimeout: 10000 };
const server =
  certFile && keyFile
    ? createHttpsServer(
        {
          ...serverOptions,
          cert: await readFile(certFile),
          key: await readFile(keyFile),
        },
        serve,
      )
    : createServer(serverOptions, serve);

function listeningPort() {
  const address = server.address();
  if (!address || typeof address === 'string')
    throw new Error('Сервер не открыл TCP-порт.');
  return address.port;
}

server.listen(port, '0.0.0.0', () => {
  const actualPort = listeningPort();
  console.log(`Экран ведущего: ${protocol}://127.0.0.1:${actualPort}`);
  if (preferredAddress)
    console.log(
      `Вход с телефона: ${protocol}://${preferredAddress.address}:${actualPort}/join`,
    );
});
