import assert from 'node:assert/strict';
import test from 'node:test';
import { createVoiceRound } from '../server/services/voice-round.ts';
import type { Player } from '../server/services/voice-round.ts';
import {
  defaultTheme,
  describePresets,
  gamePresets,
} from '../server/models/game-themes.ts';
import { validateGame } from '../server/models/game-library.ts';
import { planTeamTurns } from '../server/services/team-turns.ts';
import type { GameTheme } from '../server/models/game-themes.ts';

function setup(questions = defaultTheme.questions) {
  let time = 1_000;
  const players = new Map<string, Player>([
    ['first', { number: 1, name: 'Лена', score: 0 }],
    ['second', { number: 2, name: 'Саша', score: 0 }],
  ]);
  return {
    players,
    round: createVoiceRound(players, questions, () => time),
    tick: (milliseconds: number) => {
      time += milliseconds;
    },
  };
}

test('voice-volume counts time inside the changing zone and rejects repeated or late samples', () => {
  const { round, players, tick } = setup([
    {
      kind: 'voice-volume',
      line: 'Пой ровным голосом',
      answer: '',
      audioStartSeconds: 8,
      audioEndSeconds: 20,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.sampleVolume('first', 1, 0.55), false);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('first', 1, 'Ответ'), false);
  assert.equal(round.sampleVolume('first', 1, 1.5), false);
  for (let bucket = 0; bucket < 24; bucket++) {
    assert.equal(
      round.sampleVolume('first', 1, bucket < 12 ? 0.55 : 0.33),
      true,
    );
    assert.equal(round.sampleVolume('first', 1, 0.55), false);
    assert.equal(round.sampleVolume('second', 1, 0.55), true);
    tick(500);
  }
  assert.equal(round.sampleVolume('first', 1, 0.55), false);
  const result = round.view('first');
  assert.equal(result.phase, 'revealed');
  assert.equal(result.volumeHeldMs, 12_000);
  assert.equal(result.points, 10);
  assert.equal(players.get('first')?.score, 10);
  assert.equal(players.get('second')?.score, 5);
});

test('voice-volume scores a team once using the mean hold of its players', () => {
  const players = new Map<string, Player>([
    ['first', { number: 1, name: 'Лена', score: 0, team: 1 }],
    ['second', { number: 2, name: 'Саша', score: 0, team: 2 }],
    ['third', { number: 3, name: 'Ника', score: 0, team: 1 }],
  ]);
  let time = 0;
  const first = {
    kind: 'voice-volume',
    line: 'Держи громкость',
    answer: '',
    songId: 'one',
    audioStartSeconds: 0,
    audioEndSeconds: 6,
  } as const;
  const round = createVoiceRound(
    players,
    [first, { ...first, songId: 'two' }],
    () => time,
    30,
    2,
  );
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1), true);
  for (let bucket = 0; bucket < 12; bucket++) {
    assert.equal(round.sampleVolume('first', 1, 0.55), true);
    assert.equal(round.sampleVolume('second', 1, 0.55), false);
    time += 500;
  }
  const teammate = round.view('third');
  assert.equal(teammate.phase, 'revealed');
  assert.equal(teammate.points, 5);
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [5, 0, 0],
  );
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view().activeTeam, 2);
});

test('chorus choices open after the clip and only the selected correct line scores', () => {
  const choices = [
    'Сцена ждёт людей',
    'Мы увидим новый день',
    'Скоро погаснет свет',
  ];
  const { round, players } = setup([
    {
      kind: 'finish-chorus',
      line: 'Какую строку поют дальше?',
      answer: choices[0],
      choices,
      audioStartSeconds: 2,
      audioEndSeconds: 6,
      audioContinuationEndSeconds: 11,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const ready = round.view('first');
  assert.equal(ready.phase, 'audio-ready');
  assert.equal('choices' in ready || 'answer' in ready, false);
  assert.equal(round.submit('first', 1, choices[0]), false);
  assert.equal(round.startAudio(1), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.deepEqual(new Set(opened.choices), new Set(choices));
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.equal('answer' in opened, false);
  assert.equal(round.submit('first', 1, 'Другой ответ'), false);
  assert.equal(round.submit('first', 1, choices[0]), true);
  assert.equal(round.submit('second', 1, choices[1]), true);
  const revealed = round.view('first');
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.answer, choices[0]);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('ready scenarios contain 5, 6 and 7 rounds and can be copied into the editor', async () => {
  const readyGames = gamePresets.filter(({ ready }) => ready);
  assert.deepEqual(
    describePresets(readyGames).map(
      ({ roundCount, questionCount, durationSeconds }) => [
        roundCount,
        questionCount,
        durationSeconds,
      ],
    ),
    [
      [5, 15, 30],
      [6, 18, 30],
      [7, 21, 30],
    ],
  );
  for (const game of readyGames) {
    const draft = await validateGame({ ...game });
    assert.equal(draft.questions.length, game.questions.length);
    const { round } = setup(draft.questions);
    const rounds = new Set<number>();
    let phase: 'waiting' | 'revealed' = 'waiting';
    for (const [index, question] of draft.questions.entries()) {
      assert.equal(round.advance(phase, index), true);
      rounds.add(round.view().roundNumber);
      for (const player of ['first', 'second']) {
        assert.equal(
          round.submit(
            player,
            index + 1,
            question.answer,
            question.wrongWordIndex,
          ),
          true,
        );
      }
      phase = 'revealed';
    }
    assert.equal(rounds.size, draft.questions.length / 3);
    assert.equal(round.advance('revealed', draft.questions.length), true);
    assert.equal(round.view().phase, 'finished');
  }
});

test('singing waits for backing playback and accepts the missing word or completed line', () => {
  const { round, players } = setup([
    {
      kind: 'sing-missing-word',
      line: 'На сцене, под светом ___ стою.',
      answer: 'огней',
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view().phase, 'audio-ready');
  assert.equal(round.submit('first', 1, 'огней'), false);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('first', 1, 'огней'), true);
  assert.equal(
    round.submit('second', 1, 'На сцене под светом огней стою'),
    true,
  );
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 1);
});

test('three teams each get a complete verse and chorus from different songs', () => {
  const verse = {
    kind: 'sing-missing-word',
    songSection: 'verse',
    songId: 'first',
    line: 'Мы вышли на сцену.\nНад нами горят ___.',
    answer: 'огни',
    audioStartSeconds: 4,
    audioEndSeconds: 30,
  } as const;
  const chorus = {
    ...verse,
    songSection: 'chorus',
    audioStartSeconds: 35,
    audioEndSeconds: 60,
  } as const;
  const questions: GameTheme['questions'] = [
    { kind: 'emoji-song', line: '🎤 🎶', answer: 'Разминка' },
    verse,
    chorus,
    { ...verse, songId: 'second' },
    { ...chorus, songId: 'second' },
    { ...verse, songId: 'third' },
    { ...chorus, songId: 'third' },
  ];
  assert.deepEqual(planTeamTurns(questions, 3), { turns: [1, 1, 2, 3] });
  assert.ok(planTeamTurns([verse, chorus], 3).error);
  assert.ok(planTeamTurns([verse, chorus, verse, chorus], 2).error);
  const players = new Map<number, Player>(
    [1, 2, 3, 4].map((number) => [
      number,
      {
        number,
        name: String(number),
        score: 0,
        team: number === 4 ? 1 : number,
      },
    ]),
  );
  let time = 1_000;
  const round = createVoiceRound(
    new Map([...players].map(([number, player]) => [String(number), player])),
    questions,
    () => time,
    30,
    3,
  );
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('1', 1, 'Разминка'), true);

  for (const [index, question] of questions.slice(1).entries()) {
    const number = index + 2;
    const team = Math.floor(index / 2) + 1;
    const playerId = String(team);
    assert.equal(round.advance('revealed', number - 1), true);
    const state = round.view(playerId);
    assert.equal(state.activeTeam, team);
    assert.equal(state.songSection, question.songSection);
    assert.equal(state.roundEnd, question.songSection === 'chorus');
    assert.equal(round.startAudio(number), true);
    assert.equal(round.submit(String((team % 3) + 1), number, 'огни'), false);
    assert.equal(round.submit(playerId, number, 'Над нами горят огни'), true);
    assert.equal(round.view(playerId).phase, 'answering');
    assert.equal(round.submit('4', number, 'огни'), false);
    assert.ok(
      question.audioEndSeconds !== undefined &&
        question.audioStartSeconds !== undefined,
    );
    time += (question.audioEndSeconds - question.audioStartSeconds) * 1000;
    assert.equal(round.view(playerId).phase, 'revealed');
    if (team === 1) {
      const teammate = round.view('4');
      assert.equal(teammate.phase, 'revealed');
      assert.equal(teammate.points, 1);
      assert.equal(round.submit('4', number, 'огни'), false);
    }
  }
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [4, 2, 2, 0],
  );
});

test('intro clips advance in order and lock points at the moment of submission', () => {
  const { round, players, tick } = setup([
    { kind: 'intro-song', line: 'Послушайте вступление', answer: 'Песня' },
  ]);
  players.set('third', { number: 3, name: 'Ника', score: 0 });
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1, 1), false);
  assert.equal(round.submit('first', 1, 'Песня'), false);
  assert.equal(round.startAudio(1, 0), true);
  const first = round.view();
  assert.ok(first.phase === 'answering');
  assert.equal(first.introStep, 0);
  assert.equal(round.startAudio(1, 2), false);
  assert.equal(round.submit('first', 1, 'Песня'), true);
  tick(5000);
  assert.equal(round.startAudio(1, 1), true);
  assert.equal(round.startAudio(1, 0), false);
  assert.equal(round.submit('second', 1, 'Песня'), true);
  assert.equal(round.startAudio(1, 2), true);
  const last = round.view();
  assert.ok(last.phase === 'answering');
  assert.equal(last.introStep, 2);
  assert.equal(last.deadline, first.deadline);
  assert.equal(round.submit('third', 1, 'Песня'), true);
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [3, 2, 1],
  );
  assert.equal(round.startAudio(1, 2), false);
});

test('word substitution has independent points and hides the marked word before reveal', () => {
  const { round, players } = setup([
    {
      kind: 'word-substitution',
      line: 'На варежку с неба упала ромашка.',
      wrongWordIndex: 5,
      answer: 'снежинка',
    },
    {
      kind: 'word-substitution',
      line: 'Из-за леса вышло яблоко.',
      wrongWordIndex: 3,
      answer: 'солнце',
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal('wrongWordIndex' in round.view(), false);
  assert.equal(round.submit('first', 1, 'снежинка', 8), false);
  assert.equal(round.submit('first', 1, '', 5), true);
  assert.equal(round.submit('second', 1, 'Снежинка.', 4), true);
  const partial = round.view('first');
  assert.ok(partial.phase === 'revealed');
  assert.equal(partial.wrongWordIndex, 5);
  assert.equal(partial.wordFound, true);
  assert.equal(partial.replacementCorrect, false);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 1);
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.submit('first', 2, 'солнце', 3), true);
  assert.equal(round.submit('second', 2, 'луна', 1), true);
  assert.equal(round.submit('first', 2, 'солнце', 3), true);
  assert.equal(players.get('first')?.score, 3);
  assert.equal(players.get('second')?.score, 1);
});

test('a backing track waits for playback and restarting audio does not reset the timer', () => {
  const { round, players, tick } = setup([
    { kind: 'backing-track', line: 'Послушайте минусовку', answer: 'Песня' },
  ]);
  assert.equal(round.startAudio(0), false);
  assert.equal(round.advance('waiting', 0), true);
  tick(60_000);
  const beforePlayback = round.view();
  assert.equal(beforePlayback.phase, 'audio-ready');
  assert.equal('deadline' in beforePlayback, false);
  assert.equal('answer' in beforePlayback, false);
  assert.equal(round.submit('first', 1, 'Песня'), false);
  assert.equal(round.startAudio(2), false);
  assert.equal(round.startAudio(1), true);
  const duringPlayback = round.view();
  assert.ok(duringPlayback.phase === 'answering');
  tick(10_000);
  assert.equal(round.startAudio(1), true);
  const afterReplay = round.view();
  assert.ok(afterReplay.phase === 'answering');
  assert.equal(afterReplay.deadline, duringPlayback.deadline);
  assert.equal(round.skipAudio(1), false);
  assert.equal(round.submit('first', 1, 'Песня'), true);
  tick(20_000);
  assert.equal(round.submit('second', 1, 'Песня'), false);
  assert.equal(players.get('first')?.score, 1);
});

test('the host can skip an unplayable backing track without awarding points', () => {
  const { round, players } = setup([
    { kind: 'backing-track', line: 'Послушайте минусовку', answer: 'Песня' },
    { line: 'Завтра будет ___', answer: 'праздник' },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.skipAudio(1), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(players.get('first')?.score, 0);
  assert.equal(round.startAudio(1), false);
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view().phase, 'answering');
});

function assertResult(
  round: ReturnType<typeof createVoiceRound>,
  playerId: string,
  correct: boolean,
) {
  const result = round.view(playerId);
  assert.ok(result.phase === 'revealed');
  assert.equal(result.correct, correct);
}

test('emoji answers score 2 before the public hint and 1 from the hint deadline', () => {
  const game = gamePresets.find(({ id }) => id === 'new-year-emoji');
  assert.ok(game);
  const { round, players, tick } = setup(game.questions);
  assert.equal(round.advance('waiting', 0), true);
  const start = round.view();
  assert.ok(start.phase === 'answering');
  assert.equal(start.kind, 'emoji-song');
  assert.equal(start.hint, undefined);
  assert.equal('answer' in start, false);
  tick(14_999);
  assert.equal(round.submit('first', 1, '5 минут'), true);
  tick(1);
  const afterHalf = round.view();
  assert.ok(afterHalf.phase === 'answering');
  assert.ok(afterHalf.hint);
  assert.equal(round.submit('second', 1, 'Пять минут!'), true);
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 1);
  assert.equal(round.submit('first', 1, '5 минут'), true);
  assert.equal(players.get('first')?.score, 2);
});

test('all submissions close the question and award each point once', () => {
  const { round, players } = setup();
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, ' КУРАНТЫ. '), true);
  assert.equal('answer' in round.view('first'), false);
  assert.equal(players.get('first')?.score, 0);
  assert.equal(round.submit('first', 1, 'ошибка'), true);
  assert.equal(round.submit('second', 1, 'ветер'), true);
  assertResult(round, 'first', true);
  assertResult(round, 'second', false);
  assert.equal(round.submit('first', 1, 'куранты'), true);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);

  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.advance('revealed', 1), false);
  assert.equal(round.submit('first', 1, 'куранты'), false);
  assert.equal(round.submit('first', 2, 'елка'), true);
  assert.equal(round.submit('second', 2, 'ёлка!'), true);
  assert.equal(round.advance('revealed', 2), true);
  assert.equal(round.submit('first', 3, 'фейерверк!'), true);
  assert.equal(round.submit('second', 3, 'салют'), true);
  assertResult(round, 'first', true);
  assertResult(round, 'second', true);
  assert.equal(players.get('first')?.score, 3);
  assert.equal(players.get('second')?.score, 2);
});

test('deadline rejects late answers and late joiners wait for the next question', () => {
  const { round, players, tick } = setup();
  assert.equal(round.advance('waiting', 0), true);
  players.set('third', { number: 3, name: 'Ника', score: 0 });
  const lateJoin = round.view('third');
  assert.ok(lateJoin.phase === 'answering');
  assert.equal(lateJoin.eligible, false);
  assert.equal(round.submit('third', 1, 'куранты'), false);
  tick(29_999);
  assert.equal(round.submit('first', 1, 'куранты'), true);
  tick(1);
  assert.equal(round.submit('second', 1, 'куранты'), false);
  assert.equal(round.view('second').phase, 'revealed');
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
  assert.equal(round.advance('revealed', 1), true);
  const nextQuestion = round.view('third');
  assert.ok(nextQuestion.phase === 'answering');
  assert.equal(nextQuestion.eligible, true);
  tick(30_000);
  assert.equal(round.advance('revealed', 2), true);
  tick(30_000);
  assert.equal(round.advance('revealed', 3), true);
  assert.equal(round.view().phase, 'finished');
});
