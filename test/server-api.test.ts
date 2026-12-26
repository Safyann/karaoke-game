import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { createRequestHandler } from '../server/app.ts';

async function openServer(context: TestContext) {
  const server = createServer(
    createRequestHandler({
      protocol: 'http',
      networkAddresses: [{ name: 'Wi-Fi', address: '127.0.0.1' }],
      listeningPort,
    }),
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

test('HTTP handler shares a room between host, player and QR while keeping isolated instances', async (context) => {
  const origin = await openServer(context);
  const isolated = await openServer(context);
  const post = (path: string, data: object, playerId?: string) =>
    fetch(origin + path, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(playerId && { 'X-Player-Id': playerId }),
      },
      body: JSON.stringify(data),
    });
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
