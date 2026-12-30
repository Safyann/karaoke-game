import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import type { TestContext } from 'node:test';
import QRCode from 'qrcode';
import type { PublicHost } from '../server/middlewares/access.ts';
import { readPublicHost } from '../server/middlewares/access.ts';
import type { roomView } from '../server/models/room.ts';
import type { KaraokeGapsView } from '../shared/game/karaoke-gaps.ts';
import { encodeSongUpload } from '../shared/game/song-upload.ts';

const temporaryGames = await mkdtemp(join(tmpdir(), 'karaoke-test-games-'));
process.env.KARAOKE_GAMES_DIR = temporaryGames;
process.env.KARAOKE_GAME_IMAGES_DIR = join(temporaryGames, 'images');
process.env.KARAOKE_LIBRARY_DIR = join(temporaryGames, 'library');
const { createRequestHandler } = await import('../server/app.ts');
const { listGameOptions, loadPresets, saveGame, validateGame } =
  await import('../server/models/game-library.ts');
const { describePresets, roundStarts } =
  await import('../server/models/game-themes.ts');
const { saveSong } = await import('../server/models/song-library.ts');
after(() => rm(temporaryGames, { recursive: true, force: true }));

async function openServer(context: TestContext, publicHost?: PublicHost) {
  const server = createServer(
    createRequestHandler(
      {
        protocol: 'http',
        networkAddresses: [{ name: 'Wi-Fi', address: '127.0.0.1' }],
        listeningPort,
      },
      publicHost,
    ),
  );
  function listeningPort() {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    return address.port;
  }
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  context.after(
    () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  );
  return `http://127.0.0.1:${listeningPort()}`;
}

function postAt(origin: string) {
  return (path: string, data: object, playerId?: string) =>
    fetch(origin + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(playerId && { 'X-Player-Id': playerId }),
      },
      body: JSON.stringify(data),
    });
}

test('Swagger UI and its specification are served from the game origin', async (context) => {
  const origin = await openServer(context);
  const docs = await fetch(origin + '/api/docs');
  assert.equal(docs.status, 200);
  const html = await docs.text();
  assert.match(html, /id="swagger-ui"/);

  for (const [path, contentType] of [
    ['/api/docs/swagger-ui.css', /text\/css/],
    ['/api/docs/swagger-ui-bundle.js', /javascript/],
    ['/api/docs/init.js', /javascript/],
  ] as const) {
    assert.ok(html.includes(path));
    const asset = await fetch(origin + path);
    assert.equal(asset.status, 200);
    assert.match(asset.headers.get('content-type') ?? '', contentType);
    await asset.arrayBuffer();
  }

  const spec = await fetch(origin + '/openapi.yaml');
  assert.equal(spec.status, 200);
  assert.match(spec.headers.get('content-type') ?? '', /application\/yaml/);
  assert.match(await spec.text(), /^openapi: 3\.0\.3\b/);
});

test('HTTP handler shares a room between host, player and QR while keeping isolated instances', async (context) => {
  const origin = await openServer(context);
  const isolated = await openServer(context);
  const post = postAt(origin);
  const create = await post('/api/host', { presetId: 'new-year-party' });
  assert.equal(create.status, 200);
  const { code, round } = (await create.json()) as {
    code: string;
    round: { id: string };
  };
  const path = `/api/rooms/${code}`;
  const playerId = 'a'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Ника', playerId })).status,
    201,
  );
  assert.equal(
    (
      await post(path + '/advance', {
        roundId: round.id,
        phase: 'waiting',
        question: 0,
      })
    ).status,
    200,
  );
  const answered = await post(
    path + '/answer',
    { roundId: round.id, question: 1, answer: 'Пять минут' },
    playerId,
  );
  assert.equal(answered.status, 200);
  const result = (await answered.json()) as { player: { score: number } };
  assert.equal(result.player.score, 2);
  const qr = await fetch(origin + path + '/qr?address=127.0.0.1');
  assert.equal(qr.headers.get('content-type'), 'image/png');
  assert.ok((await qr.arrayBuffer()).byteLength > 0);
  assert.equal((await fetch(isolated + path)).status, 404);
  const games = (await (await fetch(origin + '/api/games')).json()) as {
    presets: { id: string }[];
  };
  assert.ok(
    games.presets.some(({ id }: { id: string }) => id === 'new-year-party'),
  );
  assert.equal((await fetch(origin + '/api/library')).status, 200);
});

test('public host sessions protect controls and use the canonical origin for guest invitations', async (context) => {
  const publicHost = readPublicHost({
    KARAOKE_PUBLIC_ORIGIN: 'https://karaoke.example/',
    KARAOKE_HOST_PASSWORD: 'host password used in tests',
  });
  assert.ok(publicHost);
  const allowedOrigin = publicHost.origin;
  const origin = await openServer(context, publicHost);
  const guestPost = postAt(origin);
  assert.equal((await guestPost('/api/host', {})).status, 403);
  assert.equal((await fetch(origin + '/api/games')).status, 403);
  assert.equal((await fetch(origin + '/api/library')).status, 403);

  function hostPost(
    path: string,
    data: object,
    cookie?: string,
    source = allowedOrigin,
  ) {
    return fetch(origin + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: source,
        ...(cookie && { Cookie: cookie }),
      },
      body: JSON.stringify(data),
      redirect: 'manual',
    });
  }

  const loginPath = '/api/host/login';
  const credentials = { password: publicHost.password };
  assert.equal((await guestPost(loginPath, credentials)).status, 403);
  assert.equal((await hostPost(loginPath, { password: 'wrong' })).status, 401);
  const login = await hostPost(loginPath, credentials);
  assert.equal(login.status, 200);
  const sessionCookie = login.headers.get('set-cookie');
  assert.ok(sessionCookie);
  assert.match(sessionCookie, /^__Host-karaoke-host=[a-f0-9]{64};/);
  assert.match(sessionCookie, /; Secure(?:;|$)/);
  assert.match(sessionCookie, /; HttpOnly(?:;|$)/);
  assert.match(sessionCookie, /; SameSite=Strict(?:;|$)/);
  const cookie = sessionCookie.split(';')[0];

  assert.equal(
    (await hostPost('/api/host', {}, cookie, 'https://other.example')).status,
    403,
  );
  const create = await hostPost('/api/host', {}, cookie);
  assert.equal(create.status, 200);
  const { code, round } = (await create.json()) as {
    code: string;
    round: { id: string };
  };
  const roomPath = `/api/rooms/${code}`;
  const hostRoomPath = roomPath + '?view=host';
  const hostSnapshot = await fetch(origin + hostRoomPath, {
    headers: { Cookie: cookie },
  });
  assert.equal(hostSnapshot.status, 200);
  assert.equal(
    ((await hostSnapshot.json()) as { round: typeof round }).round.id,
    round.id,
  );

  const settings = await fetch(origin + '/api/host', {
    headers: { Cookie: cookie },
  });
  const { publicOrigin, networkAddresses } = (await settings.json()) as {
    publicOrigin: string;
    networkAddresses: unknown[];
  };
  assert.equal(publicOrigin, publicHost.origin);
  assert.deepEqual(networkAddresses, []);
  const qrPath = roomPath + '/qr?address=192.168.1.1';
  assert.equal((await fetch(origin + qrPath)).status, 404);
  const qr = await fetch(origin + qrPath, {
    headers: {
      Cookie: cookie,
      'X-Forwarded-Host': 'other.example',
      'X-Forwarded-Proto': 'http',
    },
  });
  assert.equal(qr.headers.get('content-type'), 'image/png');
  assert.deepEqual(
    Buffer.from(await qr.arrayBuffer()),
    await QRCode.toBuffer(`${publicHost.origin}/join?room=${code}`, {
      width: 512,
      margin: 4,
      errorCorrectionLevel: 'M',
    }),
  );
  const playerId = 'c'.repeat(32);
  assert.equal(
    (await guestPost(roomPath + '/join', { name: 'Ника', playerId })).status,
    201,
  );
  const advance = { roundId: round.id, phase: 'waiting', question: 0 };
  assert.equal(
    (await guestPost(roomPath + '/advance', advance, playerId)).status,
    403,
  );
  assert.equal(
    (
      await guestPost(
        roomPath + '/karaoke-transcript',
        {
          roundId: round.id,
          question: 1,
          transcript: 'пение',
        },
        playerId,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await guestPost(
        roomPath + '/finish',
        { roundId: round.id, question: 1, scope: 'game' },
        playerId,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await hostPost(
        roomPath + '/advance',
        advance,
        cookie,
        'https://other.example',
      )
    ).status,
    403,
  );
  assert.equal(
    (await hostPost(roomPath + '/advance', advance, cookie)).status,
    200,
  );
  assert.equal((await hostPost('/api/host/logout', {}, cookie)).status, 303);
  const expiredSnapshot = await fetch(origin + hostRoomPath, {
    headers: { Cookie: cookie },
  });
  assert.equal(expiredSnapshot.status, 401);
  assert.deepEqual(await expiredSnapshot.json(), {
    error: 'Войдите как ведущий.',
  });
  assert.deepEqual(await (await fetch(origin + roomPath)).json(), { code });
  assert.equal(
    (await fetch(origin + '/api/host', { headers: { Cookie: cookie } })).status,
    403,
  );

  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(
      (await hostPost(loginPath, { password: 'wrong' })).status,
      401,
    );
  }
  const blocked = await hostPost(loginPath, credentials);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) > 0);
  // Чужие ошибки не закрывают вход: прокси дописывает адрес клиента последним.
  const fromOtherAddress = await fetch(origin + loginPath, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: publicOrigin,
      'X-Forwarded-For': '203.0.113.7',
    },
    body: JSON.stringify(credentials),
  });
  assert.equal(fromOtherAddress.status, 200);
});

test('public host configuration requires an HTTPS origin and a password together', () => {
  assert.equal(readPublicHost({}), undefined);
  assert.throws(
    () => readPublicHost({ KARAOKE_PUBLIC_ORIGIN: 'https://karaoke.example' }),
    /KARAOKE_HOST_PASSWORD/,
  );
  for (const origin of [
    'http://karaoke.example',
    'https://karaoke.example/path',
    'https://user@karaoke.example',
  ]) {
    assert.throws(
      () =>
        readPublicHost({
          KARAOKE_PUBLIC_ORIGIN: origin,
          KARAOKE_HOST_PASSWORD: 'host password used in tests',
        }),
      /KARAOKE_PUBLIC_ORIGIN/,
    );
  }
});

test('song uploads respect the configured limit including multipart overhead', async (context) => {
  const previous = process.env.KARAOKE_MAX_SONG_UPLOAD_BYTES;
  process.env.KARAOKE_MAX_SONG_UPLOAD_BYTES = '1024';
  let origin;
  try {
    origin = await openServer(context);
  } finally {
    if (previous === undefined) {
      delete process.env.KARAOKE_MAX_SONG_UPLOAD_BYTES;
    } else {
      process.env.KARAOKE_MAX_SONG_UPLOAD_BYTES = previous;
    }
  }
  const path = origin + '/api/library';
  const library = await fetch(path);
  assert.equal(library.headers.get('x-max-song-upload-bytes'), '1024');

  const form = new FormData();
  form.set('title', 'Файл для проверки загрузки');
  form.set('backing', new File([new Uint8Array(1024)], 'fixture.wav'));
  await assert.rejects(encodeSongUpload(form, 1024), /Лимит загрузки/);
  const rejected = await fetch(path, {
    method: 'POST',
    headers: { Origin: origin },
    body: form,
  });
  assert.equal(rejected.status, 413);

  form.set('backing', new File([new Uint8Array(32)], 'fixture.wav'));
  const { body, contentType } = await encodeSongUpload(form, 1024);
  const accepted = await fetch(path, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': contentType },
    body,
  });
  assert.equal(accepted.status, 201);
  const song = (await accepted.json()) as {
    title: string;
    assets: { name: string }[];
  };
  assert.equal(song.title, form.get('title'));
  assert.equal(song.assets[0].name, 'fixture.wav');
});

test('the intro finale replaces the last round only when the library fills it', async (context) => {
  const library = join(temporaryGames, 'library');
  const clear = () => rm(library, { recursive: true, force: true });
  await clear();
  context.after(clear);
  let finales: string[][] = [];
  for (let count = 1; count <= 15; count += 1) {
    const form = new FormData();
    form.set('title', `Вступление ${count}`);
    form.set('track', new File([new Uint8Array(48)], 'fixture.wav'));
    await saveSong(form);
    const ready = (await loadPresets()).filter((preset) => preset.ready);
    assert.equal(ready.length, 3);
    for (const { questions } of ready) {
      assert.equal(questions.length, 30);
      assert.equal(
        questions.filter(({ kind }) => kind === 'intro-song').length,
        count < 5 ? 0 : 5,
      );
    }
    finales = ready.map(({ questions }) =>
      questions
        .filter(({ kind }) => kind === 'intro-song')
        .map(({ answer }) => answer),
    );
  }
  assert.equal(new Set(finales.flat()).size, 15);

  // Повреждённая карточка не мешает остальным.
  const broken = join(library, '11111111-1111-1111-1111-111111111111');
  await mkdir(broken);
  await writeFile(join(broken, 'song.json'), '{');
  context.mock.method(console, 'error', () => {});
  assert.equal((await loadPresets()).filter(({ ready }) => ready).length, 3);
});

test('decade questions derive three choices from the release year and validate the track', async () => {
  const form = new FormData();
  form.set('title', 'Запись для проверки года');
  form.set('artist', 'Исполнитель');
  form.set('track', new File([new Uint8Array(48)], 'fixture.wav'));
  const song = await saveSong(form);
  const question = {
    kind: 'guess-decade',
    songId: song.id,
    audioAssetId: song.assets[0].id,
    audioStartSeconds: 2,
    audioEndSeconds: 10,
    releaseYear: 2003,
    answer: '1990-е',
    choices: ['1990-е'],
  };
  const draft = {
    title: 'Проверка года',
    category: 'Тест',
    durationSeconds: 30,
  };
  const game = await validateGame({ ...draft, questions: [question] });
  assert.equal(game.questions[0].answer, '2000-е');
  assert.deepEqual(game.questions[0].choices, ['1990-е', '2000-е', '2010-е']);
  assert.equal(game.questions[0].songTitle, song.title);
  assert.equal(game.questions[0].releaseYear, 2003);
  for (const invalid of [
    { releaseYear: '2003' },
    { releaseYear: 2003.5 },
    { releaseYear: 1899 },
    { releaseYear: new Date().getFullYear() + 1 },
    { audioAssetId: '' },
  ]) {
    await assert.rejects(
      validateGame({ ...draft, questions: [{ ...question, ...invalid }] }),
    );
  }
});

test('a film question keeps the options and recording title private until the right phase', async (context) => {
  const form = new FormData();
  form.set('title', 'Запись для проверки фильма');
  form.set('track', new File([new Uint8Array(48)], 'fixture.wav'));
  const song = await saveSong(form);
  const question = {
    kind: 'guess-film',
    songId: song.id,
    audioAssetId: song.assets[0].id,
    audioStartSeconds: 2,
    audioEndSeconds: 10,
    answer: 'Первый фильм',
    choices: ['Первый фильм', 'Второй фильм', 'Третий фильм'],
  };
  const draft = {
    title: 'Проверка кино',
    category: 'Тест',
    durationSeconds: 30,
  };
  await assert.rejects(
    validateGame({
      ...draft,
      questions: [
        {
          ...question,
          choices: ['Второй фильм', 'Третий фильм', 'Четвёртый фильм'],
        },
      ],
    }),
  );
  const saved = await saveGame(
    await validateGame({ ...draft, questions: [question] }),
  );
  assert.ok(saved);
  const origin = await openServer(context);
  const post = postAt(origin);
  const { code } = (await (await post('/api/host', {})).json()) as {
    code: string;
  };
  const path = `/api/rooms/${code}`;
  const chosen = await post(path + '/theme', { themeId: saved.id });
  const { round } = (await chosen.json()) as { round: { id: string } };
  const playerId = 'c'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Лена', playerId })).status,
    201,
  );
  const action = { roundId: round.id, question: 1 };
  const advanced = await post(path + '/advance', {
    ...action,
    question: 0,
    phase: 'waiting',
  });
  const ready = (await advanced.json()) as {
    round: { phase: string };
    audioUrl: string;
  };
  assert.equal(ready.round.phase, 'audio-ready');
  assert.equal(ready.audioUrl, `/api/library/${song.id}/${song.assets[0].id}`);
  assert.equal('choices' in ready.round, false);
  const played = await post(path + '/play-audio', action);
  const answering = (await played.json()) as {
    round: { phase: string; choices: string[] };
  };
  assert.equal(answering.round.phase, 'answering');
  assert.deepEqual(new Set(answering.round.choices), new Set(question.choices));
  assert.equal('answer' in answering.round, false);
  assert.equal('songTitle' in answering.round, false);
  const answered = await post(
    path + '/answer',
    { ...action, answer: question.answer },
    playerId,
  );
  const result = (await answered.json()) as {
    player: { score: number };
    round: { answer: string; songTitle: string };
  };
  assert.equal(result.player.score, 1);
  assert.equal(result.round.answer, question.answer);
  assert.equal(result.round.songTitle, song.title);
});

test('original and cover use separate recordings and show credits only after the answer', async (context) => {
  const origin = await openServer(context);
  const post = postAt(origin);
  const songTitle = 'Песня для проверки';
  const artists = ['Первый исполнитель', 'Второй исполнитель'];
  const songs = await Promise.all(
    artists.map((artist) => {
      const form = new FormData();
      form.set('title', songTitle);
      form.set('artist', artist);
      form.set('track', new File([new Uint8Array(48)], 'fixture.wav'));
      return saveSong(form);
    }),
  );
  const clips = songs.map((song) => ({
    songId: song.id,
    audioAssetId: song.assets[0].id,
    startSeconds: 0,
    endSeconds: 8,
  }));
  const draft = {
    title: 'Проверка кавера',
    category: 'Тест',
    durationSeconds: 30,
  };
  await assert.rejects(
    validateGame({
      ...draft,
      questions: [{ kind: 'original-cover', clips: [clips[0], clips[0]] }],
    }),
  );
  await assert.rejects(
    validateGame({
      ...draft,
      questions: [{ kind: 'song-pair', clips }],
    }),
  );
  const game = await saveGame(
    await validateGame({
      ...draft,
      questions: [{ kind: 'original-cover', clips }],
    }),
  );
  assert.ok(game);
  const response = await post('/api/host', {});
  const { code } = (await response.json()) as { code: string };
  const path = `/api/rooms/${code}`;
  const chosen = await post(path + '/theme', { themeId: game.id });
  const { round } = (await chosen.json()) as { round: { id: string } };
  const playerId = 'd'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Лена', playerId })).status,
    201,
  );
  const ready = await post(path + '/advance', {
    roundId: round.id,
    question: 0,
    phase: 'waiting',
  });
  const first = (await ready.json()) as { audioUrl: string };
  const playback = (step: number) =>
    post(path + '/play-audio', {
      roundId: round.id,
      question: 1,
      step,
    });
  assert.equal((await playback(1)).status, 409);
  const second = (await (await playback(0)).json()) as {
    audioUrl: string;
    round: { phase: string };
  };
  assert.notEqual(first.audioUrl, second.audioUrl);
  assert.match(second.audioUrl, new RegExp(songs[1].id));
  assert.equal(second.round.phase, 'audio-ready');
  const answering = (await (await playback(1)).json()) as {
    round: { phase: string };
  };
  assert.equal(answering.round.phase, 'answering');
  assert.equal('recordingArtists' in answering.round, false);
  assert.equal('answer' in answering.round, false);
  const answered = await post(
    path + '/answer',
    { roundId: round.id, question: 1, answer: songTitle },
    playerId,
  );
  const result = (await answered.json()) as {
    player: { score: number };
    round: { phase: string; recordingArtists: string[] };
  };
  assert.equal(result.round.phase, 'revealed');
  assert.equal(result.player.score, 1);
  assert.deepEqual(result.round.recordingArtists, artists);
});

test('picture questions publish the clue image and keep its answer hidden', async (context) => {
  const origin = await openServer(context);
  const post = postAt(origin);
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=',
    'base64',
  );
  const upload = (body: Buffer) =>
    fetch(origin + '/api/game-images', {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: new Uint8Array(body),
    });
  assert.equal((await upload(Buffer.from('not an image'))).status, 400);
  const accepted = await upload(png);
  assert.equal(accepted.status, 201);
  const { id } = (await accepted.json()) as { id: string };
  const image = await fetch(origin + '/api/game-images/' + id);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  const answer = 'Название песни для теста';
  const question = {
    kind: 'picture-song',
    line: 'Описание рисунка',
    answer,
    imageId: id,
  };
  const draft = {
    title: 'Проверка картин',
    category: 'Тест',
    durationSeconds: 30,
    questions: [question],
  };
  await assert.rejects(
    validateGame({
      ...draft,
      questions: [{ ...question, imageId: '0'.repeat(64) + '.png' }],
    }),
  );
  const game = await saveGame(await validateGame(draft));
  assert.ok(game);
  const response = await post('/api/host', {});
  const { code } = (await response.json()) as { code: string };
  const path = `/api/rooms/${code}`;
  const selected = await post(path + '/theme', { themeId: game.id });
  assert.equal(selected.status, 200);
  const { round } = (await selected.json()) as { round: { id: string } };
  const playerId = 'c'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Лена', playerId })).status,
    201,
  );
  const opened = await post(path + '/advance', {
    roundId: round.id,
    question: 0,
    phase: 'waiting',
  });
  assert.equal(opened.status, 200);
  const visible = await fetch(origin + path, {
    headers: { 'X-Player-Id': playerId },
  });
  const player = (await visible.json()) as {
    round: { phase: string; line: string; imageId: string; answer?: string };
  };
  assert.equal(player.round.phase, 'answering');
  assert.equal(player.round.imageId, id);
  assert.equal(player.round.line, question.line);
  assert.equal('answer' in player.round, false);
  const answered = await post(
    path + '/answer',
    { roundId: round.id, question: 1, answer },
    playerId,
  );
  assert.equal(answered.status, 200);
  const result = (await answered.json()) as {
    player: { score: number };
    round: { answer: string };
  };
  assert.equal(result.player.score, 1);
  assert.equal(result.round.answer, answer);
});

test('concurrent edits from the same game revision leave only the winning edit on disk', async (context) => {
  const origin = await openServer(context);
  const draft = {
    title: 'Версии игры',
    category: 'Тест',
    durationSeconds: 30,
    questions: [{ line: 'Пробный ___', answer: 'ответ' }],
  };
  const created = await postAt(origin)('/api/games', draft);
  assert.equal(created.status, 201);
  const { id, revision } = (await created.json()) as {
    id: string;
    revision: number;
  };
  const updates = await Promise.all(
    ['Версия из первой вкладки', 'Версия из второй вкладки'].map((title) =>
      fetch(origin + '/api/games/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...draft, title, revision }),
      }),
    ),
  );
  assert.deepEqual(updates.map(({ status }) => status).sort(), [200, 409]);
  const [winner, loser] = updates[0].ok ? updates : [...updates].reverse();
  const saved = (await winner.json()) as {
    id: string;
    title: string;
    revision: number;
  };
  assert.equal(saved.id, id);
  assert.equal(saved.revision, revision + 1);
  assert.match(((await loser.json()) as { error: string }).error, /изменилась/);

  const listed = await fetch(origin + '/api/games');
  const { custom } = (await listed.json()) as { custom: (typeof saved)[] };
  assert.deepEqual(
    custom.filter((game) => game.id === id),
    [saved],
  );
});

test('reordered lines accept a full permutation over HTTP and score the exact order', async (context) => {
  const solution = [
    'Первая строка состоит из нескольких слов.',
    'Вторая строка продолжается здесь.',
    'Третья строка дополняет пример.',
    'Четвёртая строка завершает пример.',
  ];
  const correctOrder = solution.join('\n');
  const game = await saveGame(
    await validateGame({
      title: 'Порядок строк',
      category: 'Тест',
      durationSeconds: 30,
      questions: [{ kind: 'reorder-lines', answer: correctOrder }],
    }),
  );
  assert.ok(game);
  const origin = await openServer(context);
  const post = postAt(origin);
  const create = await post('/api/host', {});
  assert.equal(create.status, 200);
  const { code } = (await create.json()) as { code: string };
  const path = `/api/rooms/${code}`;
  const selected = await post(path + '/theme', { themeId: game.id });
  assert.equal(selected.status, 200);
  const { round } = (await selected.json()) as { round: { id: string } };
  const first = 'a'.repeat(32);
  const second = 'b'.repeat(32);
  for (const [playerId, name] of [
    [first, 'Ника'],
    [second, 'Саша'],
  ]) {
    assert.equal((await post(path + '/join', { name, playerId })).status, 201);
  }
  const opened = await post(path + '/advance', {
    roundId: round.id,
    phase: 'waiting',
    question: 0,
  });
  assert.equal(opened.status, 200);
  const { round: active } = (await opened.json()) as {
    round: { kind: string; phase: string; choices: string[]; answer?: string };
  };
  assert.equal(active.kind, 'reorder-lines');
  assert.equal(active.phase, 'answering');
  assert.equal('answer' in active, false);
  assert.deepEqual(new Set(active.choices), new Set(solution));
  assert.notDeepEqual(active.choices, solution);
  assert.ok(correctOrder.length > 80);

  const submit = (answer: string, playerId: string) =>
    post(
      path + '/answer',
      { roundId: round.id, question: 1, answer },
      playerId,
    );
  assert.equal((await submit(solution[0], first)).status, 409);
  assert.equal(
    (await submit([solution[0], ...solution.slice(0, -1)].join('\n'), first))
      .status,
    409,
  );
  assert.equal((await submit(active.choices.join('\n'), second)).status, 200);
  const answered = await submit(correctOrder, first);
  assert.equal(answered.status, 200);
  const result = (await answered.json()) as {
    player: { score: number };
    players: { name: string; score: number }[];
    round: { answer: string; phase: string };
  };
  assert.equal(result.round.phase, 'revealed');
  assert.equal(result.round.answer, correctOrder);
  assert.equal(result.player.score, 1);
  assert.equal(result.players.find(({ name }) => name === 'Саша')?.score, 0);
});

test('the host can end a round or game early without closing the room or changing recorded scores', async (context) => {
  const game = await saveGame(
    await validateGame({
      title: 'Досрочное завершение',
      category: 'Тест',
      durationSeconds: 30,
      questions: [
        { kind: 'emoji-song', line: '🌙 🌃', answer: 'Луна' },
        { kind: 'emoji-song', line: '⭐ 🔭', answer: 'Звезда' },
        { kind: 'emoji-song', line: '☀️ 🌅', answer: 'Солнце' },
        { kind: 'missing-word', line: 'В темноте горел ___', answer: 'фонарь' },
      ],
    }),
  );
  assert.ok(game);
  const origin = await openServer(context);
  const post = postAt(origin);
  const created = await post('/api/host', {});
  const { code } = (await created.json()) as { code: string };
  const roomPath = `/api/rooms/${code}`;
  const firstPlayer = 'a'.repeat(32);
  const secondPlayer = 'b'.repeat(32);
  for (const [playerId, name] of [
    [firstPlayer, 'Ника'],
    [secondPlayer, 'Саша'],
  ]) {
    assert.equal(
      (await post(roomPath + '/join', { playerId, name })).status,
      201,
    );
  }

  const selected = await post(roomPath + '/theme', { themeId: game.id });
  const { round } = (await selected.json()) as { round: { id: string } };
  const roundId = round.id;
  assert.equal(
    (
      await post(roomPath + '/advance', {
        roundId,
        phase: 'waiting',
        question: 0,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await post(
        roomPath + '/answer',
        { roundId, question: 1, answer: 'Луна' },
        firstPlayer,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await post(
        roomPath + '/answer',
        { roundId, question: 1, answer: 'Комета' },
        secondPlayer,
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await post(roomPath + '/advance', {
        roundId,
        phase: 'revealed',
        question: 1,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await post(
        roomPath + '/answer',
        { roundId, question: 2, answer: 'Звезда' },
        firstPlayer,
      )
    ).status,
    200,
  );

  const endRound = { roundId, question: 2, scope: 'round' };
  assert.equal(
    (await post(roomPath + '/finish', { ...endRound, question: 1 })).status,
    409,
  );
  const ended = await post(roomPath + '/finish', endRound);
  assert.equal(ended.status, 200);
  const intermission = (await ended.json()) as {
    round: { phase: string; roundEnd: boolean };
    players: { score: number }[];
  };
  assert.equal(intermission.round.phase, 'round-ended');
  assert.equal(intermission.round.roundEnd, true);
  assert.deepEqual(
    intermission.players.map(({ score }) => score),
    [2, 0],
  );
  assert.equal((await post(roomPath + '/finish', endRound)).status, 409);
  assert.equal(
    (
      await post(
        roomPath + '/answer',
        { roundId, question: 2, answer: 'Звезда' },
        secondPlayer,
      )
    ).status,
    409,
  );

  const next = await post(roomPath + '/advance', {
    roundId,
    question: 2,
    phase: 'round-ended',
  });
  assert.equal(next.status, 200);
  const nextSnapshot = (await next.json()) as {
    round: { phase: string; question: number; roundNumber: number };
  };
  assert.equal(nextSnapshot.round.phase, 'answering');
  assert.equal(nextSnapshot.round.question, 4);
  assert.equal(nextSnapshot.round.roundNumber, 2);

  const finish = await post(roomPath + '/finish', {
    roundId,
    question: 4,
    scope: 'game',
  });
  assert.equal(finish.status, 200);
  const playerView = await fetch(origin + roomPath, {
    headers: { 'X-Player-Id': firstPlayer },
  });
  assert.equal(playerView.status, 200);
  const final = (await playerView.json()) as {
    player: { score: number };
    round: { phase: string; answer?: string };
  };
  assert.equal(final.round.phase, 'finished');
  assert.equal(final.round.answer, undefined);
  assert.equal(final.player.score, 2);
});

test('a saved karaoke game links its backing track and shares the host microphone score', async (context) => {
  const form = new FormData();
  form.set('title', 'Минусовка для проверки таймкодов');
  form.set('artist', 'Исполнитель для проверки');
  form.set('backing', new File([new Uint8Array(48)], 'fixture.wav'));
  const song = await saveSong(form);
  const draft = await validateGame({
    title: 'Пробный таймкод',
    category: 'Тест',
    durationSeconds: 30,
    questions: [
      {
        kind: 'karaoke-gaps',
        line: '[0]*Фонарь\n[0.1]*ярко.',
        songId: song.id,
        audioStartSeconds: 0,
        audioEndSeconds: 4,
      },
    ],
  });
  assert.equal(draft.questions[0].songTitle, song.title);
  assert.equal(draft.questions[0].songArtist, song.artist);
  delete draft.questions[0].songTitle;
  delete draft.questions[0].songArtist;
  const game = await saveGame(draft);
  assert.ok(game);
  const origin = await openServer(context);
  const post = postAt(origin);
  const { code } = (await (await post('/api/host', {})).json()) as {
    code: string;
  };
  const path = `/api/rooms/${code}`;
  const { round } = (await (
    await post(path + '/theme', { themeId: game.id })
  ).json()) as { round: { id: string } };
  const roundId = round.id;
  const ready = await post(path + '/advance', {
    roundId,
    question: 0,
    phase: 'waiting',
  });
  assert.equal(ready.status, 200);
  const readyState = (await ready.json()) as {
    audioUrl: string;
    round: { songTitle: string; songArtist: string };
  };
  assert.match(readyState.audioUrl, /^\/api\/library\//u);
  assert.equal(readyState.round.songTitle, song.title);
  assert.equal(readyState.round.songArtist, song.artist);
  assert.doesNotMatch(JSON.stringify(readyState.round), /ярко/iu);
  assert.equal(
    (await post(path + '/play-audio', { roundId, question: 1 })).status,
    200,
  );

  const response = await post(path + '/karaoke-transcript', {
    roundId,
    question: 1,
    transcript: 'ярко',
  });
  assert.deepEqual(await response.json(), { accepted: true });
  const playerId = 'c'.repeat(32);
  await post(path + '/join', { name: 'Зритель', playerId });
  const playerRoom = await fetch(origin + path, {
    headers: { 'X-Player-Id': playerId },
  });
  assert.equal(playerRoom.status, 200);
  const state = (await playerRoom.json()) as {
    round: {
      karaokeGaps: KaraokeGapsView;
      songTitle: string;
      songArtist: string;
    };
    player: { score: number };
  };
  assert.equal(state.round.karaokeGaps.hits, 1);
  assert.equal(state.round.karaokeGaps.total, 1);
  assert.equal(state.round.songTitle, song.title);
  assert.equal(state.round.songArtist, song.artist);
  assert.equal(state.player.score, 0);
  assert.match(JSON.stringify(state.round), /Фонарь/u);
  assert.deepEqual(state.round.karaokeGaps.lines[1][0].result, {
    word: 'ярко',
    correct: true,
  });

  const reloaded = (await (await fetch(origin + path)).json()) as {
    round: { phase: string; karaokeGaps: { attempt: number } };
  };
  assert.equal(reloaded.round.phase, 'answering');
  const restart = await post(path + '/play-audio', {
    roundId,
    question: 1,
    restartAttempt: reloaded.round.karaokeGaps.attempt,
  });
  assert.equal(restart.status, 200);
  const reset = (await restart.json()) as typeof state & typeof reloaded;
  assert.equal(reset.round.phase, 'audio-ready');
  assert.equal(reset.round.karaokeGaps.hits, 0);
  const started = await post(path + '/play-audio', { roundId, question: 1 });
  assert.equal(started.status, 200);
  const secondAttempt = (await started.json()) as typeof reloaded;
  assert.equal(secondAttempt.round.karaokeGaps.attempt, 2);
  const preview = await post(path + '/karaoke-transcript', {
    roundId,
    question: 1,
    attempt: 2,
    transcript: 'ярко',
  });
  assert.deepEqual(await preview.json(), { accepted: true });
});

test('ready scenarios play the saved karaoke songs inside their existing rounds', async (context) => {
  const songs = await Promise.all(
    Array.from({ length: 11 }, (_, i) => {
      const form = new FormData();
      form.set('title', `Песня для караоке ${i + 1}`);
      form.set('backing', new File([new Uint8Array(48)], 'fixture.wav'));
      return saveSong(form);
    }),
  );
  const sources = await Promise.all(
    (['karaoke-gaps', 'karaoke-substitution'] as const).map(async (kind) =>
      saveGame(
        await validateGame({
          title:
            kind === 'karaoke-gaps'
              ? 'Караоке · Пропуски · 11 песен'
              : 'Караоке · Замена слов · 11 песен',
          category: 'Тест',
          durationSeconds: 30,
          questions: songs.map(({ id }) => ({
            kind,
            songId: id,
            line:
              kind === 'karaoke-gaps'
                ? '[0]Здесь [1]*лёд'
                : '[0]Здесь [1]снег=лёд',
            audioStartSeconds: 0,
            audioEndSeconds: 3,
          })),
        }),
      ),
    ),
  );
  assert.ok(sources[0] && sources[1]);
  const savedGames = [sources[0], sources[1]];
  context.after(() =>
    Promise.all(
      savedGames.map(({ id }) =>
        rm(join(temporaryGames, `${id}.json`), { force: true }),
      ),
    ),
  );
  const ready = await loadPresets(savedGames);
  assert.deepEqual(
    describePresets(ready).map(({ roundCount, questionCount }) => [
      roundCount,
      questionCount,
    ]),
    [
      [6, 30],
      [6, 30],
      [6, 30],
    ],
  );
  const gapSongIds = new Set<string | undefined>();
  const substitutionSongIds = new Set<string | undefined>();
  const backingIds = new Map(songs.map(({ id, assets }) => [id, assets[0].id]));
  for (const { questions } of ready) {
    const starts = roundStarts(questions, true);
    assert.deepEqual(starts, [0, 5, 10, 15, 20, 25]);
    const gaps = questions.slice(starts[1], starts[2]);
    const substitutions = questions.slice(starts[2], starts[3]);
    assert.ok(gaps.every(({ kind }) => kind === 'karaoke-gaps'));
    assert.ok(
      substitutions.every(({ kind }) => kind === 'karaoke-substitution'),
    );
    gaps.forEach(({ songId }) => gapSongIds.add(songId));
    substitutions.forEach(({ songId }) => substitutionSongIds.add(songId));
    assert.equal(
      new Set([...gaps, ...substitutions].map(({ songId }) => songId)).size,
      10,
    );
    for (const { songId, audioAssetId } of [...gaps, ...substitutions]) {
      assert.ok(songId);
      assert.equal(audioAssetId, backingIds.get(songId));
    }
  }
  assert.deepEqual(gapSongIds, new Set(songs.map(({ id }) => id)));
  assert.deepEqual(substitutionSongIds, gapSongIds);
  const options = listGameOptions(ready, savedGames);
  assert.equal(options.length, ready.length);

  const origin = await openServer(context);
  const post = postAt(origin);
  const opened = (await (await post('/api/host', {})).json()) as ReturnType<
    typeof roomView
  >;
  const path = `/api/rooms/${opened.code}`;
  const roundId = opened.round.id;
  assert.equal(
    (await post(path + '/join', { name: 'Игрок', playerId: 'b'.repeat(32) }))
      .status,
    201,
  );
  assert.equal(
    (await post(path + '/advance', { roundId, question: 0, phase: 'waiting' }))
      .status,
    200,
  );
  assert.equal(
    (await post(path + '/finish', { roundId, question: 1, scope: 'round' }))
      .status,
    200,
  );
  const response = await post(path + '/advance', {
    roundId,
    question: 1,
    phase: 'round-ended',
  });
  assert.equal(response.status, 200);
  const current = (await response.json()) as ReturnType<typeof roomView>;
  assert.equal(current.round.kind, 'karaoke-gaps');
  assert.equal(current.round.roundNumber, 2);
  assert.equal(current.round.roundEnd, false);
  assert.equal(
    current.audioUrl,
    `/api/library/${songs[0].id}/${songs[0].assets[0].id}`,
  );
  assert.ok(current.audioUrl);
  assert.equal((await fetch(origin + current.audioUrl)).status, 200);
});

test('the host can credit or reject a text answer over HTTP', async (context) => {
  const game = await saveGame(
    await validateGame({
      title: 'Ручная оценка',
      category: 'Тест',
      durationSeconds: 30,
      questions: [
        { kind: 'emoji-song', line: '5️⃣ ⏱️', answer: 'Пять минут' },
        { kind: 'emoji-song', line: '❄️ 🎄', answer: 'Зима' },
      ],
    }),
  );
  assert.ok(game);
  const origin = await openServer(context);
  const post = postAt(origin);
  const { code } = (await (await post('/api/host', {})).json()) as {
    code: string;
  };
  const path = `/api/rooms/${code}`;
  const chosen = await post(path + '/theme', { themeId: game.id });
  const { round } = (await chosen.json()) as { round: { id: string } };
  const first = 'a'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Лена', playerId: first })).status,
    201,
  );
  assert.equal(
    (
      await post(path + '/advance', {
        roundId: round.id,
        phase: 'waiting',
        question: 0,
      })
    ).status,
    200,
  );
  // Ответ с опечаткой: сверка строк даёт «мимо», но ведущий может засчитать.
  const answered = await post(
    path + '/answer',
    { roundId: round.id, question: 1, answer: 'Пять минит' },
    first,
  );
  const answeredText = await answered.text();
  assert.equal(answeredText.includes(first), false);
  const judge = (counted: boolean, question = 1) =>
    post(path + '/judge', {
      roundId: round.id,
      question,
      answerFor: 1,
      counted,
    });
  for (const counted of [true, false, true]) {
    const response = await judge(counted);
    assert.equal(response.status, 200);
    const text = await response.text();
    assert.equal(text.includes(first), false);
    const room = JSON.parse(text) as {
      players: { score: number }[];
      round: { answers: { text: string; judged: boolean }[] };
    };
    assert.equal(room.players[0].score, counted ? 2 : 0);
    assert.equal(room.round.answers[0].text, 'Пять минит');
    assert.equal(room.round.answers[0].judged, counted);
  }
  assert.equal((await judge(true, 2)).status, 409);
});

test('the host removes players without losing team points and closes the room', async (context) => {
  const origin = await openServer(context);
  const post = postAt(origin);
  const create = async () =>
    (await (
      await post('/api/host', { presetId: 'new-year-party' })
    ).json()) as {
      code: string;
    };
  const { code } = await create();
  const path = `/api/rooms/${code}`;
  const ids = ['a', 'b', 'c', 'd', 'e'].map((letter) => letter.repeat(32));
  for (const [index, playerId] of ids.entries()) {
    await post(path + '/join', { name: `Игрок ${index + 1}`, playerId });
  }
  await post(path + '/mode', { teamCount: 2 });
  const remove = (number: number) => post(path + '/remove-player', { number });
  const read = async (response: Response) =>
    (await response.json()) as {
      players: { number: number; name: string; team: number; score: number }[];
      round: { id: string };
    };

  // До старта номера и команды выравниваются.
  assert.equal((await remove(1)).status, 200);
  const lobby = await read(await fetch(origin + path));
  assert.deepEqual(
    lobby.players.map(({ number, name, team }) => [number, name, team]),
    [
      [1, 'Игрок 2', 1],
      [2, 'Игрок 3', 2],
      [3, 'Игрок 4', 1],
      [4, 'Игрок 5', 2],
    ],
  );
  const roundId = lobby.round.id;
  await post(path + '/advance', { roundId, phase: 'waiting', question: 0 });
  assert.equal((await remove(1)).status, 409);
  await post(
    path + '/answer',
    { roundId, question: 1, answer: 'Пять минут' },
    ids[1],
  );
  const during = await read(await remove(1));
  assert.deepEqual(
    during.players.map(({ number, score }) => [number, score]),
    [
      [2, 0],
      [3, 2],
      [4, 0],
    ],
  );
  assert.equal((await remove(3)).status, 409);
  assert.equal(
    (await fetch(origin + path, { headers: { 'X-Player-Id': ids[1] } })).status,
    403,
  );
  // Новый игрок занимает свободный номер и место в той же команде.
  const joined = (await (
    await post(path + '/join', { name: 'Новый', playerId: 'f'.repeat(32) })
  ).json()) as { player: { number: number; team: number } };
  assert.deepEqual([joined.player.number, joined.player.team], [1, 1]);

  assert.equal((await post(path + '/close', {})).status, 200);
  assert.equal((await fetch(origin + path)).status, 404);
  assert.notEqual((await create()).code, undefined);
});

test('pantomime requires two players, keeps the title private and rotates performers', async (context) => {
  const game = await saveGame(
    await validateGame({
      title: 'Проверка пантомимы',
      category: 'Тест',
      durationSeconds: 30,
      questions: [
        { kind: 'pantomime', answer: 'Первое название' },
        { kind: 'pantomime', answer: 'Второе название' },
      ],
    }),
  );
  assert.ok(game);
  const origin = await openServer(context);
  const post = postAt(origin);
  const create = await post('/api/host', {});
  assert.equal(create.status, 200);
  const { code } = (await create.json()) as { code: string };
  const path = `/api/rooms/${code}`;
  const selected = await post(path + '/theme', { themeId: game.id });
  assert.equal(selected.status, 200);
  const { round } = (await selected.json()) as { round: { id: string } };
  const roundId = round.id;
  const first = 'a'.repeat(32);
  const second = 'b'.repeat(32);
  assert.equal(
    (await post(path + '/join', { name: 'Ника', playerId: first })).status,
    201,
  );
  const start = () =>
    post(path + '/advance', { roundId, question: 0, phase: 'waiting' });
  assert.equal((await start()).status, 409);
  assert.equal(
    (await post(path + '/join', { name: 'Саша', playerId: second })).status,
    201,
  );
  const opened = await start();
  assert.equal(opened.status, 200);
  const hostText = await opened.text();
  assert.ok(hostText.includes('Ника'));
  assert.ok(!hostText.includes('Первое название'));
  const playerRound = async (playerId: string) => {
    const response = await fetch(origin + path, {
      headers: { 'X-Player-Id': playerId },
    });
    assert.equal(response.status, 200);
    const { round } = (await response.json()) as {
      round: {
        phase: string;
        performerName?: string;
        isPerformer?: true;
        songToAct?: string;
        eligible?: boolean;
      };
    };
    return round;
  };
  const performer = await playerRound(first);
  const guesser = await playerRound(second);
  assert.equal(performer.songToAct, 'Первое название');
  assert.equal(performer.eligible, false);
  assert.equal(guesser.songToAct, undefined);
  assert.equal(guesser.eligible, true);
  const answer = { roundId, question: 1, answer: 'Первое название' };
  assert.equal((await post(path + '/answer', answer, first)).status, 409);
  const result = await post(path + '/answer', answer, second);
  assert.equal(result.status, 200);
  const revealed = (await result.json()) as {
    round: { phase: string; answer: string };
    player: { score: number };
  };
  assert.equal(revealed.round.phase, 'revealed');
  assert.equal(revealed.round.answer, 'Первое название');
  assert.equal(revealed.player.score, 1);
  assert.equal(
    (await post(path + '/advance', { roundId, question: 1, phase: 'revealed' }))
      .status,
    200,
  );
  assert.equal((await playerRound(first)).songToAct, undefined);
  assert.equal((await playerRound(second)).songToAct, 'Второе название');
});
