import assert from 'node:assert/strict';
import test from 'node:test';
import { createKaraokeGaps } from '../server/services/karaoke-gaps.ts';
import { createVoiceRound } from '../server/services/voice-round.ts';
import type { Player } from '../server/services/voice-round.ts';
import {
  defaultTheme,
  describePresets,
  gamePresets,
  roundStarts,
} from '../server/models/game-themes.ts';
import { validateGame } from '../server/models/game-library.ts';
import { planTeamTurns } from '../server/services/team-turns.ts';
import {
  areWordSearchNeighbors,
  wordSearchTitle,
} from '../shared/game/word-search.ts';
import { splitWordParts } from '../shared/game/word-parts.ts';
import type { GameTheme } from '../server/models/game-themes.ts';

function setup(questions: GameTheme['questions']) {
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

test('artist choices stay hidden until the clip ends and score the recording artist', () => {
  const choices = ['Первый дуэт', 'Вторая группа', 'Третий артист'];
  const { round, players } = setup([
    {
      kind: 'guess-artist',
      line: 'Кто исполняет этот фрагмент?',
      answer: choices[1],
      choices,
      audioStartSeconds: 12,
      audioEndSeconds: 20,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const ready = round.view('first');
  assert.equal(ready.phase, 'audio-ready');
  assert.equal('choices' in ready || 'answer' in ready, false);
  assert.equal(round.submit('first', 1, choices[1]), false);
  assert.equal(round.startAudio(1), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.deepEqual(new Set(opened.choices), new Set(choices));
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.equal('answer' in opened, false);
  assert.equal(round.submit('first', 1, 'Другой исполнитель'), false);
  assert.equal(round.submit('first', 1, choices[1]), true);
  assert.equal(round.submit('second', 1, choices[0]), true);
  const result = round.view('first');
  assert.equal(result.phase, 'revealed');
  assert.equal(result.answer, choices[1]);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('a chorus quiz opens the title input after the middle clip', () => {
  const { round, players } = setup([
    {
      kind: 'chorus-song',
      line: 'Назовите песню по припеву',
      answer: 'Знакомая песня',
      alternatives: ['Короткое название'],
      audioStartSeconds: 54.8,
      audioEndSeconds: 62.8,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const ready = round.view('first');
  assert.equal(ready.phase, 'audio-ready');
  assert.equal('answer' in ready || 'choices' in ready, false);
  assert.equal(round.submit('first', 1, 'Знакомая песня'), false);
  assert.equal(round.startAudio(1), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.equal(opened.choices, undefined);
  assert.equal(round.submit('first', 1, 'Короткое название!'), true);
  assert.equal(round.submit('second', 1, 'Другая песня'), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('a vocal quiz waits for playback and scores a free-form title', () => {
  const { round, players } = setup([
    {
      kind: 'voice-only',
      line: 'Назовите песню по голосу',
      answer: 'Знакомая песня',
      audioStartSeconds: 0,
      audioEndSeconds: 10,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view('first').phase, 'audio-ready');
  assert.equal(round.submit('first', 1, 'Знакомая песня'), false);
  assert.equal(round.startAudio(1), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.equal(opened.choices, undefined);
  assert.equal(round.submit('first', 1, 'Знакомая песня!'), true);
  assert.equal(round.submit('second', 1, 'Другая песня'), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('a song pair opens after both clips and scores each distinct title in any order', () => {
  const { round, players } = setup([
    {
      kind: 'song-pair',
      line: 'Назовите две песни',
      answer: 'Зимняя песня\nЛетняя песня',
      clips: ['first', 'second'].map((songId) => ({
        songId,
        audioAssetId: 'track',
        startSeconds: 0,
        endSeconds: 8,
      })),
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1, 1), false);
  assert.equal(round.view().clipIndex, 0);
  assert.equal(round.startAudio(1, 0), true);
  assert.equal(round.startAudio(1, 0), true);
  assert.equal(round.view().clipIndex, 1);
  assert.equal(round.view().phase, 'audio-ready');
  assert.equal(round.submit('first', 1, 'Зимняя песня'), false);
  assert.equal(round.startAudio(1, 1), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.equal('answer' in opened, false);
  assert.equal(round.submit('first', 1, 'Летняя песня!\nЗимняя песня'), true);
  assert.equal(round.submit('second', 1, 'Зимняя песня\nЗимняя песня'), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 1);
});

test('song moments require three consecutive playback steps and score the full order', () => {
  const { round, players } = setup([
    {
      kind: 'song-moments',
      line: 'Расставьте фрагменты',
      answer: 'Фрагмент 2\nФрагмент 3\nФрагмент 1',
      songTitle: 'Зимняя песня',
      songArtist: 'Зимний дуэт',
      clips: [100, 4, 54].map((startSeconds) => ({
        songId: 'song',
        audioAssetId: 'track',
        startSeconds,
        endSeconds: startSeconds + 8,
      })),
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view().songTitle, 'Зимняя песня');
  assert.equal(round.startAudio(1, 2), false);
  assert.equal(round.startAudio(1, 0), true);
  assert.equal(round.startAudio(1, 0), true);
  assert.equal(round.view().clipIndex, 1);
  assert.equal(round.startAudio(1, 2), false);
  assert.equal(round.startAudio(1, 1), true);
  assert.equal(round.view().phase, 'audio-ready');
  assert.equal(
    round.submit('first', 1, 'Фрагмент 2\nФрагмент 3\nФрагмент 1'),
    false,
  );
  assert.equal(round.startAudio(1, 2), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal(opened.deadline - opened.serverTime, 30_000);
  assert.deepEqual(opened.choices, ['Фрагмент 1', 'Фрагмент 2', 'Фрагмент 3']);
  assert.equal(opened.songTitle, 'Зимняя песня');
  assert.equal(opened.songArtist, 'Зимний дуэт');
  assert.equal(
    round.submit('first', 1, 'Фрагмент 2\nФрагмент 2\nФрагмент 1'),
    false,
  );
  assert.equal(
    round.submit('first', 1, 'Фрагмент 2\nФрагмент 3\nФрагмент 1'),
    true,
  );
  assert.equal(
    round.submit('second', 1, 'Фрагмент 1\nФрагмент 2\nФрагмент 3'),
    true,
  );
  const revealed = round.view();
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.songTitle, 'Зимняя песня');
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('song chronology shuffles recordings, hides years, and scores only the chronological order', () => {
  const recordings = ['Ранняя — Артист', 'Средняя — Группа', 'Поздняя — Дуэт'];
  const timeline = [2003, 2012, 2023].map((year, index) => ({
    songId: String(index),
    year,
  }));
  const question = {
    kind: 'song-timeline',
    line: 'Расставьте песни',
    answer: recordings.join('\n'),
    timeline,
  } as const;
  assert.deepEqual(planTeamTurns([question, question], 2), { turns: [1, 2] });
  const { round, players } = setup([question]);
  assert.equal(round.advance('waiting', 0), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal('timeline' in opened, false);
  assert.deepEqual(new Set(opened.choices), new Set(recordings));
  assert.notDeepEqual(opened.choices, recordings);
  assert.equal(
    round.submit(
      'first',
      1,
      [recordings[0], recordings[0], recordings[2]].join('\n'),
    ),
    false,
  );
  assert.equal(round.submit('first', 1, recordings.join('\n')), true);
  assert.equal(
    round.submit('second', 1, [...recordings].reverse().join('\n')),
    true,
  );
  const revealed = round.view();
  assert.equal(revealed.phase, 'revealed');
  assert.deepEqual(
    revealed.timeline,
    timeline.map(({ year }, index) => ({ recording: recordings[index], year })),
  );
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('a shared-trait question publishes the songs and reveals its explanation after the answer', () => {
  const songGroup = [
    { title: 'Песня А', artist: 'Первый исполнитель' },
    { title: 'Песня Б', artist: 'Второй исполнитель' },
    { title: 'Песня В', artist: 'Третий исполнитель' },
  ];
  const answer = 'Один год выпуска';
  const explanation = 'Каждая запись выпущена в 2020 году.';
  const { round, players } = setup([
    {
      kind: 'song-common',
      line: 'Выберите общий признак',
      answer,
      choices: [answer, 'Один исполнитель', 'Один альбом'],
      songGroup,
      explanation,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.deepEqual(opened.songGroup, songGroup);
  assert.equal('explanation' in opened || 'answer' in opened, false);
  assert.equal(round.submit('first', 1, 'Другой ответ'), false);
  assert.equal(round.submit('first', 1, answer), true);
  assert.equal(round.submit('second', 1, 'Один альбом'), true);
  const revealed = round.view();
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.explanation, explanation);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('artist matching hides solutions, rejects reuse, and awards one point per correct pair', () => {
  const artistPairs = [
    { title: 'Песня А', artist: 'Первый' },
    { title: 'Песня Б', artist: 'Второй' },
    { title: 'Песня В', artist: 'Третий' },
  ];
  const { round, players } = setup([
    {
      kind: 'artist-match',
      line: 'Сопоставьте песни',
      answer: '',
      artistPairs,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const opened = round.view('first');
  assert.equal(opened.phase, 'answering');
  assert.equal('artistPairs' in opened, false);
  assert.deepEqual(
    opened.artistMatch?.titles,
    artistPairs.map(({ title }) => title),
  );
  assert.notDeepEqual(
    opened.artistMatch?.artists,
    artistPairs.map(({ artist }) => artist),
  );
  assert.equal(round.submit('first', 1, '0,0,1'), false);
  assert.equal(round.submit('first', 1, '0,1,3'), false);
  const correct = artistPairs.map(({ artist }) =>
    opened.artistMatch?.artists.indexOf(artist),
  );
  assert.equal(round.submit('first', 1, correct.join(',')), true);
  assert.equal(
    round.submit('second', 1, [correct[0], correct[2], correct[1]].join(',')),
    true,
  );
  const revealed = round.view();
  assert.equal(revealed.phase, 'revealed');
  assert.deepEqual(revealed.artistPairs, artistPairs);
  assert.equal(players.get('first')?.score, 3);
  assert.equal(players.get('second')?.score, 1);
});

test('next-line choices open immediately and score only the matching line', async () => {
  const game = {
    title: 'Проверка продолжения',
    category: 'Тест',
    durationSeconds: 30,
    questions: [
      {
        kind: 'next-line',
        line: 'Первый фрагмент для теста.',
        answer: 'Верное продолжение',
        choices: ['Верное продолжение', 'Другой вариант', 'Третий вариант'],
      },
    ],
  };
  const draft = await validateGame(game);
  const question = draft.questions[0];
  assert.ok(question.choices);
  assert.equal(question.line, game.questions[0].line);
  assert.equal(question.audioAssetId, undefined);
  for (const invalid of [
    { line: ' ' },
    { choices: ['Первая строка', 'Вторая строка', 'Третья строка'] },
    { choices: [question.answer, question.answer, 'Третья строка'] },
  ]) {
    await assert.rejects(
      validateGame({ ...game, questions: [{ ...question, ...invalid }] }),
    );
  }

  const { round, players } = setup(draft.questions);
  assert.equal(round.advance('waiting', 0), true);
  const host = round.view();
  const player = round.view('first');
  assert.equal(host.phase, 'answering');
  assert.equal(player.phase, 'answering');
  assert.equal(player.deadline - player.serverTime, 30_000);
  assert.deepEqual(new Set(host.choices), new Set(question.choices));
  assert.deepEqual(player.choices, host.choices);
  assert.equal('answer' in player, false);
  assert.equal(round.submit('first', 1, 'Строка вне списка'), false);
  assert.equal(round.submit('first', 1, question.answer), true);
  const wrongChoice = question.choices.find(
    (choice) => choice !== question.answer,
  );
  assert.ok(wrongChoice);
  assert.equal(round.submit('second', 1, wrongChoice), true);
  const result = round.view('first');
  assert.equal(result.phase, 'revealed');
  assert.equal(result.answer, question.answer);
  assert.equal(result.points, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('odd-line questions preserve the verse order and only score the extra line', async () => {
  const verse = ['Первая строка', 'Вторая строка', 'Третья строка'];
  const extra = 'Строка из другого куплета';
  const game = {
    title: 'Проверка лишней строки',
    category: 'Тест',
    durationSeconds: 30,
    questions: [
      { kind: 'odd-line', answer: extra, choices: [...verse, extra] },
    ],
  };
  const draft = await validateGame(game);
  for (const choices of [
    verse,
    [...verse, verse[1]],
    [...verse, extra, 'Пятая строка'],
  ]) {
    await assert.rejects(
      validateGame({ ...game, questions: [{ ...game.questions[0], choices }] }),
    );
  }
  const { round, players } = setup(draft.questions);
  assert.equal(round.advance('waiting', 0), true);
  const active = round.view('first');
  assert.equal(active.phase, 'answering');
  assert.equal(active.choices?.length, 4);
  assert.deepEqual(
    active.choices?.filter((choice) => choice !== extra),
    verse,
  );
  assert.equal('answer' in active, false);
  assert.equal(round.submit('first', 1, 'Нет среди вариантов'), false);
  assert.equal(round.submit('first', 1, extra), true);
  assert.equal(round.submit('second', 1, verse[0]), true);
  const revealed = round.view('first');
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.answer, extra);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);
});

test('the host sees every typed answer and can credit or reject each one', () => {
  const { round, players } = setup([
    { kind: 'emoji-song', line: '5️⃣ ⏱️', answer: 'Пять минут' },
    {
      kind: 'song-common',
      line: 'Что объединяет «Пять минут» и «Три белых коня»?',
      answer: 'Обе — новогодние',
      choices: ['Обе — новогодние', 'Обе — детские', 'Обе — лирические'],
    },
  ]);
  const hostAnswers = () => {
    const view = round.view();
    return view.phase === 'revealed' ? view.answers : undefined;
  };
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, 'Пять минит'), true);
  assert.equal(round.submit('second', 1, 'Пять минут'), true);
  assert.deepEqual(hostAnswers(), [
    {
      number: 1,
      name: 'Лена',
      text: 'Пять минит',
      points: 0,
      maxPoints: 2,
      judged: undefined,
    },
    {
      number: 2,
      name: 'Саша',
      text: 'Пять минут',
      points: 2,
      maxPoints: 2,
      judged: undefined,
    },
  ]);
  const own = round.view('first');
  assert.equal(own.phase === 'revealed' && own.answers, undefined);

  // Повторное решение не удваивает счёт.
  assert.equal(round.judgeAnswer(1, 1, true), true);
  assert.equal(round.judgeAnswer(1, 1, true), true);
  assert.equal(players.get('first')?.score, 2);
  assert.equal(round.judgeAnswer(2, 1, false), true);
  assert.equal(players.get('second')?.score, 0);
  const credited = round.view('first');
  assert.equal(credited.phase === 'revealed' && credited.judged, true);
  assert.equal(round.judgeAnswer(1, 2, true), false);
  assert.equal(round.judgeAnswer(3, 1, true), false);

  // Выбор из вариантов ведущий не пересматривает.
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.submit('first', 2, 'Обе — детские'), true);
  assert.equal(round.submit('second', 2, 'Обе — новогодние'), true);
  assert.equal(hostAnswers(), undefined);
  assert.equal(round.judgeAnswer(1, 2, true), false);
});

test('crediting a word substitution gives both points', () => {
  const { round, players } = setup([
    {
      kind: 'word-substitution',
      line: 'Три чёрных коня',
      wrongWordIndex: 1,
      answer: 'белых',
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, 'белых', 1), true);
  assert.equal(round.submit('second', 1, 'белы', 1), true);
  const view = round.view();
  assert.equal(
    view.phase === 'revealed' && view.answers?.[1].text,
    'чёрных → белы',
  );
  assert.equal(round.judgeAnswer(1, 1, true), true);
  assert.equal(round.judgeAnswer(2, 1, true), true);
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 2);
});

test('punctuation, apostrophes and a note in brackets do not spoil a correct title', () => {
  for (const [answer, text, score] of [
    ['Ой, мороз, мороз', 'ой мороз мороз', 1],
    [
      "Rockin' Around the Christmas Tree",
      'Rockin’ around the Christmas tree',
      1,
    ],
    ['Зима-холода', 'Зима холода', 1],
    ['Песенка о медведях (Remastered)', 'Песенка о медведях', 1],
    ['Песенка о медведях (Remastered)', 'Песенка о зайцах', 0],
    ['(Remix)', '!!!', 0],
  ] as const) {
    const { round, players } = setup([
      { kind: 'missing-word', line: '___', answer },
    ]);
    assert.equal(round.advance('waiting', 0), true);
    assert.equal(round.submit('first', 1, text), true);
    assert.equal(round.submit('second', 1, 'мимо'), true);
    assert.equal(players.get('first')?.score, score, text);
  }
});

test('a judged answer belongs to the whole team in a team turn', () => {
  const players = new Map<string, Player>([
    ['first', { number: 1, name: 'Лена', score: 0, team: 1 }],
    ['second', { number: 2, name: 'Саша', score: 0, team: 1 }],
    ['third', { number: 3, name: 'Ника', score: 0, team: 2 }],
  ]);
  const round = createVoiceRound(
    players,
    [{ kind: 'emoji-song', line: '✉️ 🎅', answer: 'Письмо Санте' }],
    () => 0,
    30,
    2,
  );
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, 'Письмо Санта'), true);
  assert.equal(round.judgeAnswer(1, 1, true), true);
  for (const id of ['first', 'second']) {
    const view = round.view(id);
    assert.equal(view.phase === 'revealed' && view.points, 2);
    assert.equal(view.phase === 'revealed' && view.judged, true);
  }
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 0);
});

test('ready scenarios last 30, 45 and 60 minutes with 3 teams and 5 tasks per round', async () => {
  const readyGames = gamePresets.filter(({ ready }) => ready);
  assert.deepEqual(
    describePresets(readyGames).map(
      ({ roundCount, questionCount, durationSeconds }) => [
        roundCount,
        questionCount,
        durationSeconds,
        (questionCount * durationSeconds) / 60,
      ],
    ),
    [
      [6, 30, 60, 30],
      [6, 30, 90, 45],
      [6, 30, 120, 60],
    ],
  );
  // Задания не повторяются: у сценариев нет общей пары «строка + ответ», и внутри
  // каждого ни одного задания дважды. Раунды внутри сценария тоже разного типа.
  const keys = readyGames.map((game) =>
    game.questions.map(({ line, answer }) => `${line}·${answer}`),
  );
  for (const game of readyGames) {
    const starts = roundStarts(game.questions);
    const kinds = starts.map(
      (start) => game.questions[start].kind ?? 'missing-word',
    );
    assert.equal(
      new Set(kinds).size,
      kinds.length,
      `тип раунда повторяется в «${game.title}»`,
    );
    assert.ok(
      starts.every(
        (start, index) =>
          (starts[index + 1] ?? game.questions.length) - start === 5,
      ),
      `в каждом раунде «${game.title}» должно быть 5 заданий`,
    );
    assert.deepEqual(planTeamTurns(game.questions, 3), {
      turns: [1, 2, 3, 1, 2, 3],
    });
    for (const kind of ['missing-word', 'word-substitution']) {
      const round = game.questions.filter((question) => question.kind === kind);
      for (const [index, { line }] of round.entries()) {
        assert.doesNotMatch(line, /[\r\n]|[;:.!?]\s*[«"]?\p{L}/u);
        assert.ok(line.trim().split(/\s+/u).length >= 2);
        const words = splitWordParts(line).map(({ text }) => text);
        for (const { answer } of round.slice(index)) {
          assert.ok(
            !words.includes(answer),
            `задание ${index + 1} в «${game.title}» подсказывает «${answer}»`,
          );
        }
      }
    }
  }
  for (const [index, set] of keys.entries()) {
    assert.equal(
      new Set(set).size,
      set.length,
      `повтор задания в «${readyGames[index].title}»`,
    );
    for (const other of keys.slice(0, index)) {
      const shared = set.filter((key) => other.includes(key));
      assert.deepEqual(
        shared,
        [],
        `«${readyGames[index].title}» и другой сценарий`,
      );
    }
  }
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
    assert.equal(rounds.size, 6);
    assert.equal(round.advance('revealed', draft.questions.length), true);
    assert.equal(round.view().phase, 'finished');
  }
});

test('karaoke hides gap words and counts each recognized gap once in the shared round', (context) => {
  context.mock.method(Math, 'random', () => 0);
  const { round, players, tick } = setup([
    {
      kind: 'karaoke-gaps',
      line: '[0]Раз\n[1]Мы [2]*поём\n[4]Над [5]*рекой',
      answer: '',
      audioStartSeconds: 0,
      audioEndSeconds: 6,
    },
  ]);
  players.clear();
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submitKaraokeTranscript(1, 'поём'), false);
  const ready = round.view();
  assert.ok(ready.phase === 'audio-ready');
  assert.equal(ready.line, '');
  assert.deepEqual(
    ready.karaokeGaps?.lines.flat().map(({ text }) => text),
    ['Раз', 'Мы', '___', 'Над', '___'],
  );
  assert.equal(round.startAudio(1), true);
  tick(2_000);
  assert.equal(round.submitKaraokeTranscript(1, 'Мы поем рекой'), true);
  assert.equal(round.submitKaraokeTranscript(1, 'поём'), true);
  assert.equal(round.view().karaokeGaps?.hits, 1);
  assert.deepEqual(
    round
      .view()
      .karaokeGaps?.lines.flatMap((line) =>
        line.flatMap(({ result }) => (result ? [result] : [])),
      ),
    [{ word: 'поём', correct: true }],
  );
  tick(4_500);
  assert.equal(round.submitKaraokeTranscript(1, 'над рекой'), true);
  tick(2_500);
  const result = round.view();
  assert.equal(result.phase, 'revealed');
  assert.equal(result.karaokeGaps?.hits, 2);
  assert.equal(result.karaokeGaps?.total, 2);
  assert.equal(round.submitKaraokeTranscript(1, 'поём'), false);
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view().karaokeGaps?.hits, 2);
});

test('karaoke substitution shows the changed words and counts only the correct replacements', (context) => {
  context.mock.method(Math, 'random', () => 0);
  const { round, players, tick } = setup([
    {
      kind: 'karaoke-substitution',
      line: '[0]Раз\n[1]Мы [2]рисуем=поём\n[4]Над [5]горой=рекой.',
      answer: '',
      audioStartSeconds: 0,
      audioEndSeconds: 6,
    },
  ]);
  players.clear();
  assert.equal(round.advance('waiting', 0), true);
  const ready = round.view();
  assert.deepEqual(
    ready.karaokeGaps?.lines.flat().map(({ text, gap }) => [text, gap]),
    [
      ['Раз', false],
      ['Мы', false],
      ['рисуем', false],
      ['Над', false],
      ['горой.', false],
    ],
  );
  assert.doesNotMatch(JSON.stringify(ready), /поём|рекой/u);
  assert.equal(round.startAudio(1), true);
  tick(2_000);
  assert.equal(round.submitKaraokeTranscript(1, 'мы рисуем'), true);
  assert.equal(round.view().karaokeGaps?.hits, 0);
  assert.equal(round.submitKaraokeTranscript(1, 'мы поем'), true);
  assert.equal(round.submitKaraokeTranscript(1, 'поем'), true);
  assert.equal(round.view().karaokeGaps?.hits, 1);
  tick(3_000);
  assert.equal(round.submitKaraokeTranscript(1, 'над рекой'), true);
  tick(4_000);
  const result = round.view();
  assert.equal(result.phase, 'revealed');
  assert.equal(result.karaokeGaps?.hits, 2);
  assert.equal(result.karaokeGaps?.total, 2);
});

test('karaoke restores original words on intro and skipped lines in both modes', (context) => {
  const words = [
    'Раз',
    'Два',
    'Три',
    'Четыре',
    'Пять',
    'Шесть',
    'Семь',
    'Восемь',
    'Девять',
  ];
  for (const [kind, mark, prompt] of [
    ['karaoke-gaps', '*', '___'],
    ['karaoke-substitution', 'Подмена=', 'Подмена!'],
  ] as const) {
    const draws = [0.9, 0, 0.5, 0.9, 0];
    context.mock.method(Math, 'random', () => draws.shift() ?? 0);
    const script = words
      .map((word, index) => `[${index}]${mark}${word}!`)
      .join('\n');
    const karaoke = createKaraokeGaps(kind, script, 0, 9);
    assert.ok(karaoke);
    const { lines, total } = karaoke.view();
    assert.deepEqual(
      lines.map(([word]) => word.text),
      [
        'Раз!',
        'Два!',
        prompt,
        prompt,
        'Пять!',
        prompt,
        'Семь!',
        'Восемь!',
        prompt,
      ],
    );
    assert.equal(total, 4);
    karaoke.countTranscript('Раз', 0);
    karaoke.countTranscript('Пять', 4_000);
    assert.equal(karaoke.view().hits, 0);
    karaoke.startAttempt();
    karaoke.reset();
    assert.deepEqual(karaoke.view().lines, lines);
    context.mock.restoreAll();
  }
});

test('karaoke scores the marked position when the answer also appears elsewhere in the phrase', () => {
  for (const [kind, marked] of [
    ['karaoke-gaps', '*дом'],
    ['karaoke-substitution', 'сад=дом'],
  ] as const) {
    const { round, tick } = setup([
      {
        kind,
        line: `[0.1]Дом [0.6]${marked} [0.9]виден.`,
        answer: '',
        audioStartSeconds: 0,
        audioEndSeconds: 3,
      },
    ]);
    assert.equal(round.advance('waiting', 0), true);
    assert.equal(round.startAudio(1), true);
    tick(1_200);
    assert.equal(round.submitKaraokeTranscript(1, 'дом сад виден'), true);
    assert.equal(round.submitKaraokeTranscript(1, 'дом'), true);
    assert.equal(round.submitKaraokeTranscript(1, 'дом виден'), true);
    assert.equal(round.view().karaokeGaps?.hits, 0);
    assert.equal(round.submitKaraokeTranscript(1, 'дом дом виден'), true);
    assert.equal(round.view().karaokeGaps?.hits, 1);
  }
});

test('karaoke counts a late transcript containing multiple sung lines', (context) => {
  context.mock.method(Math, 'random', () => 0);
  const { round, tick } = setup([
    {
      kind: 'karaoke-gaps',
      line: '[0]Свет\n[1]Горит [2]*фонарь\n[4]Стоит [5]*скамейка\n[6]Улица [7]пустая',
      answer: '',
      audioStartSeconds: 0,
      audioEndSeconds: 10,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1), true);
  tick(8_500);
  assert.equal(
    round.submitKaraokeTranscript(
      1,
      'Горит фонарь Стоит скамейка Улица пустая',
    ),
    true,
  );
  assert.equal(round.view().karaokeGaps?.hits, 2);
});

test('karaoke can restart after the previous attempt has timed out', () => {
  const { round, tick } = setup([
    {
      kind: 'karaoke-gaps',
      line: '[0]*Фонарь',
      answer: '',
      audioStartSeconds: 0,
      audioEndSeconds: 3,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submitKaraokeTranscript(1, 'фонарь'), true);
  tick(6_000);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.restartKaraoke(1, 1), true);
  assert.equal(round.view().phase, 'audio-ready');
  assert.equal(round.view().karaokeGaps?.hits, 0);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.restartKaraoke(1, 1), false);
  assert.equal(round.submitKaraokeTranscript(1, 'фонарь', 1), false);
  assert.equal(round.view().karaokeGaps?.hits, 0);
  assert.equal(round.submitKaraokeTranscript(1, 'фонарь', 2), true);
  tick(5_999);
  assert.equal(round.view().phase, 'answering');
  tick(1);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.view().karaokeGaps?.hits, 1);
});

test('karaoke reveals missed words only in the result and hides them again on restart', () => {
  const { round, tick } = setup([
    {
      kind: 'karaoke-gaps',
      line: '[0]*Фонарь',
      answer: '',
      audioStartSeconds: 0,
      audioEndSeconds: 3,
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submitKaraokeTranscript(1, 'Лампа'), true);
  assert.equal(round.view().karaokeGaps?.lines[0][0].result, undefined);
  tick(6_000);
  assert.deepEqual(round.view().karaokeGaps?.lines[0][0].result, {
    word: 'Фонарь',
    correct: false,
  });
  assert.equal(round.restartKaraoke(1, 1), true);
  assert.equal(round.view().karaokeGaps?.lines[0][0].result, undefined);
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
  const ready = round.view();
  assert.ok(ready.phase === 'audio-ready');
  assert.equal(ready.line, 'под светом ___ стою.');
  assert.equal(round.submit('first', 1, 'огней'), false);
  assert.equal(round.startAudio(1), true);
  const answering = round.view('first');
  assert.ok(answering.phase === 'answering');
  assert.equal(answering.line, ready.line);
  assert.equal(round.submit('first', 1, 'Под светом огней стою'), true);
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
      line: 'Наступила зима. На варежку с неба упала ромашка.\nИз-за леса вышло солнце.',
      wrongWordIndex: 7,
      answer: 'снежинка',
    },
    {
      kind: 'word-substitution',
      line: 'Наступила зима. На варежку с неба упала снежинка.\nИз-за леса вышло яблоко.',
      wrongWordIndex: 11,
      answer: 'солнце',
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const firstQuestion = round.view('first');
  assert.ok(firstQuestion.phase === 'answering');
  assert.equal(firstQuestion.line, 'На варежку с неба упала ромашка.');
  assert.equal('wrongWordIndex' in firstQuestion, false);
  assert.equal(round.submit('first', 1, 'снежинка', 8), false);
  assert.equal(round.submit('first', 1, '', 5), true);
  assert.equal(round.submit('second', 1, 'Снежинка.', 4), true);
  const partial = round.view('first');
  assert.ok(partial.phase === 'revealed');
  assert.equal(partial.line, firstQuestion.line);
  assert.equal(partial.wrongWordIndex, 5);
  assert.equal(partial.wordFound, true);
  assert.equal(partial.replacementCorrect, false);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 1);
  assert.equal(round.advance('revealed', 1), true);
  const secondQuestion = round.view();
  assert.ok(secondQuestion.phase === 'answering');
  assert.equal(secondQuestion.line, 'Из-за леса вышло яблоко.');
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
  const { round, players, tick } = setup([
    {
      kind: 'emoji-song',
      line: '5️⃣⏱️',
      hint: 'Название обозначает короткий промежуток времени.',
      answer: 'Пять минут',
      alternatives: ['5 минут'],
    },
  ]);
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

test('song paraphrases can be copied and reveal their hint and scores at the correct times', async () => {
  const draft = await validateGame({ ...defaultTheme });
  const question = draft.questions.find(
    ({ kind }) => kind === 'song-paraphrase',
  );
  assert.ok(question?.hint);
  for (const invalid of [
    { line: '' },
    { hint: '' },
    { hint: 'а'.repeat(161) },
  ]) {
    await assert.rejects(
      validateGame({
        ...defaultTheme,
        questions: [{ ...question, ...invalid }],
      }),
      /нужен пересказ/,
    );
  }

  const { round, players, tick } = setup([question]);
  assert.equal(round.advance('waiting', 0), true);
  tick(14_999);
  for (const view of [round.view(), round.view('first')]) {
    assert.equal(view.phase, 'answering');
    assert.equal(view.kind, 'song-paraphrase');
    assert.equal(view.line, question.line);
    assert.equal(view.hasHint, true);
    assert.equal(view.hint, undefined);
    assert.equal('answer' in view, false);
  }
  assert.equal(round.submit('first', 1, question.answer), true);
  tick(1);
  for (const view of [round.view(), round.view('second')]) {
    assert.equal(view.phase, 'answering');
    assert.equal(view.hint, question.hint);
    assert.equal('answer' in view, false);
  }
  assert.equal(round.submit('second', 1, `${question.answer}!`), true);
  const result = round.view();
  assert.equal(result.phase, 'revealed');
  assert.equal(result.answer, question.answer);
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 1);
});

test('a lyric clue hides the next line until halfway through the timer', async () => {
  const question = {
    kind: 'guess-song-line',
    line: 'Первая строка для проверки',
    hint: 'Следующая строка для проверки',
    answer: 'Зимняя песня',
    alternatives: ['Песня о зиме'],
  };
  const game = {
    title: 'Проверка подсказки',
    category: 'Тест',
    durationSeconds: 30,
  };
  const draft = await validateGame({ ...game, questions: [question] });
  for (const invalid of [
    { line: '' },
    { line: 'Первая\nВторая' },
    { hint: 'а'.repeat(161) },
  ]) {
    await assert.rejects(
      validateGame({ ...game, questions: [{ ...question, ...invalid }] }),
    );
  }
  const withoutHint = await validateGame({
    ...game,
    questions: [{ ...question, hint: '' }],
  });
  assert.equal(withoutHint.questions[0].hint, undefined);
  const { round, players, tick } = setup(draft.questions);
  assert.equal(round.advance('waiting', 0), true);
  tick(14_999);
  const firstView = round.view('first');
  assert.equal(firstView.phase, 'answering');
  assert.equal(firstView.hint, undefined);
  assert.equal('answer' in firstView, false);
  assert.equal(round.submit('first', 1, 'Песня о зиме'), true);
  tick(1);
  const secondView = round.view('second');
  assert.equal(secondView.phase, 'answering');
  assert.equal(secondView.hint, question.hint);
  assert.equal(round.submit('second', 1, 'Зимняя песня!'), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 1);
});

test('three clues open at timer thirds and lock the points at submission', async () => {
  const question = {
    kind: 'three-clues',
    line: 'Первая подсказка для теста',
    hint: 'Вторая подсказка для теста',
    finalHint: 'Третья подсказка для теста',
    answer: 'Зимняя песня',
  };
  const game = {
    title: 'Проверка трёх подсказок',
    category: 'Тест',
    durationSeconds: 30,
  };
  const draft = await validateGame({ ...game, questions: [question] });
  for (const invalid of [
    { finalHint: '' },
    { hint: question.line },
    { finalHint: 'а'.repeat(161) },
  ]) {
    await assert.rejects(
      validateGame({ ...game, questions: [{ ...question, ...invalid }] }),
    );
  }
  const { round, players, tick } = setup(draft.questions);
  players.set('third', { number: 3, name: 'Ника', score: 0 });
  assert.equal(round.advance('waiting', 0), true);
  tick(9_999);
  const firstView = round.view('first');
  assert.equal(firstView.phase, 'answering');
  assert.equal(firstView.line, question.line);
  assert.equal(firstView.hint, undefined);
  assert.equal(firstView.finalHint, undefined);
  assert.equal('answer' in firstView, false);
  assert.equal(round.submit('first', 1, question.answer), true);
  tick(1);
  const secondView = round.view('second');
  assert.equal(secondView.phase, 'answering');
  assert.equal(secondView.hint, question.hint);
  assert.equal(secondView.finalHint, undefined);
  tick(9_999);
  assert.equal(round.submit('second', 1, question.answer), true);
  tick(1);
  const thirdView = round.view('third');
  assert.equal(thirdView.phase, 'answering');
  assert.equal(thirdView.hint, question.hint);
  assert.equal(thirdView.finalHint, question.finalHint);
  assert.equal(round.submit('third', 1, question.answer), true);
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [3, 2, 1],
  );
});

test('humming rotates the performer and only shares the title and artist with that player', () => {
  const first = {
    kind: 'hum-song',
    line: 'Угадайте песню по мелодии.',
    answer: 'Первая песня',
    songArtist: 'Первый исполнитель',
  } as const;
  const second = {
    ...first,
    answer: 'Вторая песня',
    songArtist: 'Второй исполнитель',
  };
  assert.deepEqual(planTeamTurns([first, second], 2), { turns: [1, 2] });
  const { round, players } = setup([first, second]);
  assert.equal(round.advance('waiting', 0), true);
  const humming = round.view('first');
  const guessing = round.view('second');
  assert.equal(humming.phase, 'answering');
  assert.equal(guessing.phase, 'answering');
  assert.equal(humming.songToAct, first.answer);
  assert.equal(humming.artistToAct, first.songArtist);
  assert.equal('songToAct' in guessing || 'artistToAct' in guessing, false);
  assert.equal('songToAct' in round.view(), false);
  assert.equal(round.submit('first', 1, first.answer), false);
  assert.equal(round.submit('second', 1, first.answer), true);
  assert.equal(players.get('second')?.score, 1);
  assert.equal(round.advance('revealed', 1), true);
  const nextPerformer = round.view('second');
  assert.equal(nextPerformer.phase, 'answering');
  assert.equal(nextPerformer.songToAct, second.answer);
  assert.equal(nextPerformer.artistToAct, second.songArtist);
});

test('pantomime changes the active team each turn and asks the other team to perform', () => {
  const players = new Map<string, Player>([
    ['first', { number: 1, name: 'Лена', score: 0, team: 1 }],
    ['second', { number: 2, name: 'Саша', score: 0, team: 2 }],
    ['third', { number: 3, name: 'Ника', score: 0, team: 1 }],
  ]);
  const questions = [
    { kind: 'pantomime', line: 'Показывают песню', answer: 'Первое название' },
    { kind: 'pantomime', line: 'Показывают песню', answer: 'Второе название' },
  ] as const;
  const round = createVoiceRound(players, questions, () => 1_000, 30, 2);
  assert.equal(round.advance('waiting', 0), true);
  const firstTurn = round.view('second');
  assert.equal(firstTurn.phase, 'answering');
  assert.equal(firstTurn.activeTeam, 1);
  assert.equal(firstTurn.performerName, 'Саша');
  assert.equal(firstTurn.songToAct, questions[0].answer);
  assert.equal(round.submit('third', 1, questions[0].answer), true);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.advance('revealed', 1), true);
  const secondTurn = round.view('second');
  assert.equal(secondTurn.phase, 'answering');
  assert.equal(secondTurn.activeTeam, 2);
  assert.equal(secondTurn.performerName, 'Ника');
  assert.equal(secondTurn.songToAct, undefined);
  assert.equal(round.submit('second', 2, questions[1].answer), true);
  assert.equal(round.view().phase, 'revealed');
});

test('word search gives one point per distinct title and keeps partial scores at the deadline', () => {
  const { round, players, tick } = setup([
    {
      kind: 'word-search',
      line: 'Найди песни',
      answer: 'Зимняя песня\nСнежинка',
    },
  ]);
  assert.equal(round.advance('waiting', 0), true);
  const started = round.view('first');
  assert.equal(started.phase, 'answering');
  assert.equal('answer' in started, false);
  assert.ok(started.wordSearch);
  const { cells } = started.wordSearch;
  assert.equal(cells.length, 100);
  assert.deepEqual(round.view('second').phase, 'answering');
  function pathFor(title: string) {
    const letters = [...wordSearchTitle(title)];
    function visit(path: number[]): number[] | undefined {
      if (path.length === letters.length) {
        return path;
      }
      const last = path.at(-1);
      for (const [index, letter] of cells.entries()) {
        if (
          letter !== letters[path.length] ||
          path.includes(index) ||
          (last !== undefined && !areWordSearchNeighbors(last, index))
        ) {
          continue;
        }
        const found = visit([...path, index]);
        if (found) {
          return found;
        }
      }
    }
    const found = visit([]);
    assert.ok(found, title);
    return found.join(',');
  }
  assert.equal(round.submit('first', 1, '0,99'), false);
  const firstWord = pathFor('Зимняя песня');
  const secondWord = pathFor('Снежинка');
  assert.equal(round.submit('first', 1, firstWord), true);
  assert.equal(round.submit('first', 1, firstWord), true);
  assert.equal(players.get('first')?.score, 1);
  const other = round.view('second');
  assert.equal(other.phase, 'answering');
  assert.deepEqual(other.wordSearch?.found, []);
  assert.equal(round.submit('first', 1, secondWord), true);
  assert.equal(round.submit('second', 1, secondWord), true);
  assert.equal(round.view().phase, 'answering');
  tick(30_000);
  const revealed = round.view('second');
  assert.equal(revealed.phase, 'revealed');
  assert.equal(revealed.points, 1);
  assert.equal(players.get('first')?.score, 2);
  assert.equal(players.get('second')?.score, 1);
});

const missingWordQuestions: GameTheme['questions'] = [
  { kind: 'missing-word', line: 'Прошло пять ___.', answer: 'минут' },
  { kind: 'missing-word', line: 'В комнате стоит ___.', answer: 'ёлка' },
  { kind: 'missing-word', line: 'Колокольчик ___.', answer: 'звенит' },
];

test('all submissions close the question and award each point once', () => {
  const { round, players } = setup(missingWordQuestions);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, ' МИНУТ. '), true);
  assert.equal('answer' in round.view('first'), false);
  assert.equal(players.get('first')?.score, 0);
  assert.equal(round.submit('first', 1, 'ошибка'), true);
  assert.equal(round.submit('second', 1, 'ветер'), true);
  assertResult(round, 'first', true);
  assertResult(round, 'second', false);
  assert.equal(round.submit('first', 1, 'минут'), true);
  assert.equal(players.get('first')?.score, 1);
  assert.equal(players.get('second')?.score, 0);

  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.advance('revealed', 1), false);
  assert.equal(round.submit('first', 1, 'минут'), false);
  assert.equal(round.submit('first', 2, 'елка'), true);
  assert.equal(round.submit('second', 2, 'ёлка!'), true);
  assert.equal(round.advance('revealed', 2), true);
  assert.equal(round.submit('first', 3, 'звенит!'), true);
  assert.equal(round.submit('second', 3, 'Звенит'), true);
  assertResult(round, 'first', true);
  assertResult(round, 'second', true);
  assert.equal(players.get('first')?.score, 3);
  assert.equal(players.get('second')?.score, 2);
});

test('deadline rejects late answers and late joiners wait for the next question', () => {
  const { round, players, tick } = setup(missingWordQuestions);
  assert.equal(round.advance('waiting', 0), true);
  players.set('third', { number: 3, name: 'Ника', score: 0 });
  const lateJoin = round.view('third');
  assert.ok(lateJoin.phase === 'answering');
  assert.equal(lateJoin.eligible, false);
  assert.equal(round.submit('third', 1, 'минут'), false);
  tick(29_999);
  assert.equal(round.submit('first', 1, 'минут'), true);
  tick(1);
  assert.equal(round.submit('second', 1, 'минут'), false);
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

test('karaoke relay hands off mid-clip and only awards the two singers once', () => {
  const song = {
    kind: 'karaoke-relay',
    line: 'Пойте по очереди.',
    answer: 'Зимняя песня',
    audioStartSeconds: 30,
    audioEndSeconds: 54,
  } as const;
  const { round, players, tick } = setup([song, song]);
  const second = players.get('second')!;
  players.delete('second');
  assert.equal(round.advance('waiting', 0), false);
  players.set('second', second);
  players.set('third', { number: 3, name: 'Ника', score: 0 });

  assert.equal(round.advance('waiting', 0), true);
  assert.deepEqual(round.view().relay?.singers, ['Лена', 'Саша']);
  assert.equal(round.view('first').relay?.yourTurn, 0);
  assert.equal(round.view('second').relay?.yourTurn, 1);
  assert.equal(round.view('third').relay?.yourTurn, undefined);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('first', 1, 'Зимняя песня'), false);
  assert.equal(round.scorePerformance(1, true), false);
  tick(11_999);
  assert.equal(round.view().relay?.active, 0);
  tick(1);
  assert.equal(round.view().relay?.active, 1);
  tick(12_000);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.advance('revealed', 1), false);
  assert.equal(round.scorePerformance(1, true), true);
  assert.equal(round.scorePerformance(1, true), false);
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 1, 0],
  );
  assert.equal(round.advance('revealed', 1), true);
  assert.deepEqual(round.view().relay?.singers, ['Саша', 'Ника']);
  assert.equal(round.skipAudio(2), true);
  assert.equal(round.view().relay?.awarded, false);
  assert.equal(round.scorePerformance(2, true), false);
  assert.equal(round.advance('revealed', 2), true);
});

test('sing and freeze keeps the same performer through silence and scores only after playback', () => {
  const song = {
    kind: 'sing-freeze',
    line: 'Пойте под запись.',
    answer: 'Зимняя песня',
    audioStartSeconds: 38,
    audioEndSeconds: 62,
  } as const;
  const { round, players, tick } = setup([song, song]);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view('first').freeze?.isSinger, true);
  assert.equal(round.view('second').freeze?.isSinger, false);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.view().freeze?.stage, 'sing');
  tick(7_999);
  assert.equal(round.view().freeze?.stage, 'sing');
  tick(1);
  assert.equal(round.view('first').freeze?.stage, 'silent');
  assert.equal(round.view('first').freeze?.isSinger, true);
  assert.equal(round.submit('first', 1, song.answer), false);
  assert.equal(round.scorePerformance(1, true), false);
  tick(8_000);
  assert.equal(round.view().freeze?.stage, 'resume');
  tick(8_000);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.advance('revealed', 1), false);
  assert.equal(round.scorePerformance(1, true), true);
  assert.equal(round.scorePerformance(1, true), false);
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0],
  );
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view('second').freeze?.isSinger, true);
  assert.equal(round.skipAudio(2), true);
  assert.equal(round.view().freeze?.awarded, false);
});

test('emotion rounds open a single vote per spectator and award the singer only for a majority', () => {
  const song = {
    kind: 'sing-emotion',
    line: 'Как колыбельную',
    answer: 'Зимняя песня',
    audioStartSeconds: 30,
    audioEndSeconds: 42,
  } as const;
  const { round, players, tick } = setup([song, song, song]);
  const second = players.get('second')!;
  players.delete('second');
  assert.equal(round.advance('waiting', 0), false);
  players.set('second', second);
  players.set('third', { number: 3, name: 'Ника', score: 0 });

  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view('first').emotion?.isSinger, true);
  assert.equal(round.submit('second', 1, 'Удалось'), false);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('first', 1, 'Удалось'), false);
  assert.equal(round.submit('second', 1, 'Да'), false);
  assert.equal(round.submit('second', 1, 'Удалось'), true);
  assert.equal(round.submit('second', 1, 'Не удалось'), true);
  assert.equal(round.view().emotion?.votes, undefined);
  assert.equal(round.submit('third', 1, 'Удалось'), true);
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(round.view().emotion?.votes, { positive: 2, negative: 0 });
  assert.equal(round.scorePerformance(1, true), false);

  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view('second').emotion?.isSinger, true);
  assert.equal(round.startAudio(2), true);
  assert.equal(round.submit('first', 2, 'Удалось'), true);
  assert.equal(round.submit('third', 2, 'Не удалось'), true);
  assert.deepEqual(round.view().emotion?.votes, { positive: 1, negative: 1 });

  assert.equal(round.advance('revealed', 2), true);
  assert.equal(round.startAudio(3), true);
  tick(30_000);
  assert.equal(round.submit('first', 3, 'Удалось'), false);
  assert.deepEqual(round.view().emotion?.votes, { positive: 0, negative: 0 });
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0, 0],
  );
  assert.equal(round.advance('revealed', 3), true);
});

test('creative lines stay anonymous in voting and only authors receive points', () => {
  const song = {
    kind: 'creative-line',
    line: 'Напиши пожелание.',
    answer: 'Зимняя песня',
    audioStartSeconds: 30,
    audioEndSeconds: 42,
  } as const;
  const { round, players, tick } = setup([song, song, song]);
  const second = players.get('second')!;
  players.delete('second');
  assert.equal(round.advance('waiting', 0), false);
  players.set('second', second);
  players.set('third', { number: 3, name: 'Ника', score: 0 });

  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('first', 1, 'Желаю снега'), false);
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('first', 1, '  '), false);
  assert.equal(round.submit('first', 1, 'первая\nвторая'), false);
  assert.equal(round.submit('first', 1, 'Желаю снега'), true);
  assert.equal(round.view().creativeLine?.ballot, undefined);
  assert.equal(round.voteForLine('first', 1, 0), false);
  assert.equal(round.submit('second', 1, 'Желаю тепла'), true);
  assert.equal(round.submit('third', 1, 'Желаю веселья'), true);

  const voting = round.view();
  assert.equal(voting.phase, 'answering');
  const ballot = voting.creativeLine?.ballot;
  assert.ok(ballot);
  const a = ballot.findIndex(({ text }) => text === 'Желаю снега');
  const b = ballot.findIndex(({ text }) => text === 'Желаю тепла');
  assert.ok(ballot.every((entry) => Object.keys(entry).join() === 'text'));
  assert.equal(round.view('first').creativeLine?.ballot?.[a].own, true);
  assert.equal(voting.answeredCount, 0);
  assert.equal(round.voteForLine('first', 1, a), false);
  assert.equal(round.voteForLine('first', 1, b), true);
  assert.equal(round.voteForLine('second', 1, a), true);
  assert.equal(round.voteForLine('second', 1, a), true);
  assert.equal(round.voteForLine('third', 1, a), true);
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(round.view().creativeLine?.ballot?.[a].result, {
    author: 'Лена',
    votes: 2,
    winner: true,
  });
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0, 0],
  );

  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.startAudio(2), true);
  assert.equal(round.submit('first', 2, 'Одна строчка'), true);
  tick(30_000);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.view().creativeLine?.ballot?.length, 1);
  assert.equal(round.advance('revealed', 2), true);
  assert.equal(round.startAudio(3), true);
  assert.equal(round.submit('first', 3, 'Первый вариант'), true);
  assert.equal(round.submit('second', 3, 'Второй вариант'), true);
  tick(30_000);
  assert.equal(round.view().phase, 'answering');
  assert.equal(round.view().creativeLine?.ballot?.length, 2);
  tick(20_000);
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0, 0],
  );
  assert.equal(round.advance('revealed', 3), true);
});

test('seconds auction accepts one bid per team and advances through the shortest untaken offers', () => {
  const song = {
    kind: 'seconds-auction',
    line: 'За сколько секунд вы узнаете песню?',
    answer: 'Зимняя песня',
    alternatives: ['Зимняя'],
  } as const;
  const players = new Map<string, Player>([
    ['one', { name: 'Лена', number: 1, score: 0, team: 1 }],
    ['two', { name: 'Саша', number: 2, score: 0, team: 2 }],
    ['three', { name: 'Ника', number: 3, score: 0, team: 3 }],
    ['four', { name: 'Миша', number: 4, score: 0, team: 1 }],
  ]);
  let now = 0;
  const round = createVoiceRound(players, [song, song], () => now, 15, 3);

  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view().auction?.stage, 'bidding');
  assert.equal(round.bidForSeconds('two', 1, 4), true);
  assert.equal(round.bidForSeconds('four', 1, 4), true);
  assert.equal(round.bidForSeconds('one', 1, 2), false);
  assert.equal(round.view('one').auction?.ownBid, 4);
  assert.equal(round.view('three').auction?.current, undefined);
  assert.equal(round.bidForSeconds('three', 1, 1), false);
  assert.equal(round.bidForSeconds('three', 1, 2), true);
  assert.deepEqual(round.view().auction?.current, {
    attempt: 0,
    seconds: 2,
    label: 'Команда 3',
  });
  assert.equal(round.submit('three', 1, 'Зимняя', undefined, 0), false);
  assert.equal(round.startAudio(1, 0), true);
  assert.equal(round.submit('one', 1, 'Зимняя', undefined, 0), false);
  assert.equal(round.submit('three', 1, 'Другая песня', undefined, 0), true);
  assert.deepEqual(round.view().auction?.current, {
    attempt: 1,
    seconds: 4,
    label: 'Команда 2',
  });
  assert.equal(round.startAudio(1, 0), false);
  assert.equal(round.skipAudio(1, 0), false);
  assert.equal(round.startAudio(1, 1), true);
  now += 15_000;
  assert.equal(round.view().phase, 'audio-ready');
  assert.deepEqual(round.view().auction?.current, {
    attempt: 2,
    seconds: 4,
    label: 'Команда 1',
  });
  assert.equal(round.startAudio(1, 2), true);
  assert.equal(round.submit('one', 1, ' зимняя! ', undefined, 2), true);
  assert.equal(round.submit('four', 1, 'Зимняя', undefined, 2), false);
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.view().auction?.winner, 'Команда 1');
  assert.equal(players.get('one')?.score, 1);
  assert.equal(round.advance('revealed', 1), true);
  now += 20_000;
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.view().auction?.bidCount, 0);
  assert.equal(round.advance('revealed', 2), true);
});

test('music bingo shares team cards and awards the first complete line once', () => {
  const songs = Array.from({ length: 9 }, (_, index) => ({
    title: 'Песня ' + (index + 1),
    artist: 'Исполнитель ' + (index + 1),
  }));
  const clips = songs.map((_, index) => ({
    songId: 'song-' + index,
    audioAssetId: 'track-' + index,
    startSeconds: 0,
    endSeconds: 8,
  }));
  const players = new Map<string, Player>([
    ['one', { name: 'Лена', number: 1, score: 0, team: 1 }],
    ['two', { name: 'Саша', number: 2, score: 0, team: 2 }],
    ['three', { name: 'Ника', number: 3, score: 0, team: 1 }],
  ]);
  let now = 0;
  const round = createVoiceRound(
    players,
    [
      {
        kind: 'music-bingo',
        line: 'Отмечайте услышанные песни.',
        answer: '',
        clips,
        bingoSongs: songs,
      },
    ],
    () => now,
    15,
    2,
  );

  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view().bingo?.card, undefined);
  assert.deepEqual(
    round.view('one').bingo?.card,
    round.view('three').bingo?.card,
  );
  assert.notDeepEqual(
    round.view('one').bingo?.card,
    round.view('two').bingo?.card,
  );
  assert.equal(round.markBingo('one', 1, 1, 0), false);
  assert.equal(round.startAudio(1, 2), false);

  const heard = new Set<number>();
  for (
    let draw = 1;
    draw <= 9 && round.view().phase !== 'revealed';
    draw += 1
  ) {
    const source = round.view().clipIndex;
    assert.ok(source !== undefined);
    assert.ok(!heard.has(source));
    heard.add(source);
    assert.equal(round.startAudio(1, draw), true);
    assert.equal(round.markBingo('one', 1, draw - 1, 0), false);
    const card = round.view('one').bingo?.card;
    assert.ok(card);
    const match = card.findIndex(({ title }) => title === songs[source].title);
    assert.notEqual(match, -1);
    assert.equal(round.markBingo('one', 1, draw, match), true);
    assert.equal(round.markBingo('three', 1, draw, match), false);
    if (round.view().phase !== 'revealed') {
      assert.equal(round.view('three').bingo?.card?.[match].marked, true);
      now += 15_000;
    }
  }
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.view().bingo?.winner, 'Команда 1');
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0, 0],
  );
  assert.equal(
    round.view('three').bingo?.card?.filter(({ winning }) => winning).length,
    3,
  );
  assert.equal(round.advance('revealed', 1), true);
});

test('topic blitz keeps suggestions private until review and scores each accepted song once', () => {
  const song = {
    kind: 'topic-blitz',
    line: 'Песни о зиме',
    answer: '',
    blitzExamples: [{ title: 'Зима', artist: 'Исполнитель' }],
  } as const;
  const players = new Map<string, Player>([
    ['one', { name: 'Лена', number: 1, score: 0, team: 1 }],
    ['two', { name: 'Саша', number: 2, score: 0, team: 2 }],
    ['three', { name: 'Ника', number: 3, score: 0, team: 1 }],
  ]);
  let now = 0;
  const round = createVoiceRound(players, [song, song], () => now, 60, 2);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.submit('one', 1, 'Зима'), true);
  assert.equal(round.submit('three', 1, ' зима! '), false);
  assert.equal(round.submit('three', 1, 'Снег кружится'), true);
  assert.equal(round.submit('two', 1, 'Зима'), true);
  assert.equal(round.submit('one', 1, '   '), false);

  assert.equal(round.view().blitz?.total, 3);
  assert.equal(round.view().blitz?.entries.length, 0);
  assert.equal(round.view('one').blitz?.entries.length, 2);
  assert.equal(round.view('two').blitz?.entries.length, 1);
  assert.equal(round.view('two').blitz?.examples, undefined);
  assert.equal(round.reviewBlitz(1, 1, true), false);
  now += 60_000;
  assert.equal(round.view().phase, 'revealed');
  assert.equal(round.submit('one', 1, 'Вьюга'), false);
  assert.equal(round.view().blitz?.examples?.[0].title, 'Зима');
  assert.equal(round.view().blitz?.pending, 3);
  assert.equal(round.advance('revealed', 1), false);
  assert.equal(round.reviewBlitz(1, 1, true), true);
  assert.equal(round.reviewBlitz(1, 1, true), false);
  assert.equal(round.reviewBlitz(1, 2, true), true);
  assert.equal(round.reviewBlitz(1, 3, false), true);
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 0, 1],
  );
  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view().blitz?.total, 0);
  assert.equal(round.reviewBlitz(1, 1, true), false);
});

test('hall answers hide anonymous counts until guesses close and accept tied leaders', () => {
  const song = {
    kind: 'hall-answer',
    line: 'Какую песню вы бы выбрали?',
    answer: '',
    hallSongs: [
      { title: 'Вариант A', artist: 'Первый исполнитель' },
      { title: 'Вариант B', artist: 'Второй исполнитель' },
      { title: 'Вариант C', artist: 'Третий исполнитель' },
    ],
  } as const;
  const players = new Map<string, Player>([
    ['one', { name: 'Лена', number: 1, score: 0, team: 1 }],
    ['two', { name: 'Саша', number: 2, score: 0, team: 2 }],
    ['three', { name: 'Ника', number: 3, score: 0, team: 1 }],
  ]);
  let now = 0;
  const round = createVoiceRound(
    players,
    [song, { ...song, hallVoteCounts: [9, 3, 5] }, song],
    () => now,
    20,
    2,
  );
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view().hall?.stage, 'survey');
  assert.equal(round.chooseHallAnswer('one', 1, 'guess', 0), false);
  assert.equal(round.chooseHallAnswer('one', 1, 'survey', 0), true);
  assert.equal(round.chooseHallAnswer('one', 1, 'survey', 1), false);
  assert.equal(round.view().hall?.ownChoice, undefined);
  assert.equal(round.view('two').hall?.ownChoice, undefined);
  assert.equal(round.chooseHallAnswer('two', 1, 'survey', 2), true);
  assert.equal(round.chooseHallAnswer('three', 1, 'survey', 1), true);
  assert.equal(round.view().hall?.stage, 'guess');
  assert.equal(round.view().hall?.results, undefined);
  assert.equal(round.chooseHallAnswer('three', 1, 'survey', 0), false);
  assert.equal(round.chooseHallAnswer('three', 1, 'guess', 1), true);
  assert.equal(round.chooseHallAnswer('one', 1, 'guess', 0), false);
  assert.equal(round.chooseHallAnswer('two', 1, 'guess', 2), true);
  assert.deepEqual(round.view().hall?.results, {
    votes: [1, 1, 1],
    leaders: [0, 1, 2],
  });
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [0, 1, 1],
  );

  assert.equal(round.advance('revealed', 1), true);
  assert.equal(round.view().hall?.stage, 'guess');
  assert.equal(round.view().hall?.results, undefined);
  assert.equal(round.chooseHallAnswer('one', 2, 'guess', 0), true);
  now += 20_000;
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(round.view().hall?.results, {
    votes: [9, 3, 5],
    leaders: [0],
  });

  assert.equal(round.advance('revealed', 2), true);
  now += 20_000;
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(round.view().hall?.results, {
    votes: [0, 0, 0],
    leaders: [],
  });
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [1, 1, 1],
  );
});

test('final wagers are private, bounded by team balances and settled once', () => {
  const song = {
    kind: 'final-wager',
    line: 'Угадайте песню.',
    answer: 'Зимняя песня',
  } as const;
  const players = new Map<string, Player>([
    ['one', { name: 'Лена', number: 1, score: 1, team: 1 }],
    ['two', { name: 'Саша', number: 2, score: 5, team: 2 }],
    ['three', { name: 'Ника', number: 3, score: 2, team: 1 }],
    ['four', { name: 'Миша', number: 4, score: 4, team: 3 }],
  ]);
  let now = 0;
  const round = createVoiceRound(players, [song], () => now, 20, 3);
  assert.equal(round.advance('waiting', 0), true);
  assert.equal(round.view('one').wager?.available, 3);
  assert.equal(round.placeWager('one', 1, 4), false);
  assert.equal(round.placeWager('one', 1, 1.5), false);
  assert.equal(round.placeWager('one', 1, 3), true);
  assert.equal(round.view().wager?.stake, undefined);
  assert.equal(round.view('three').wager?.stake, 3);
  assert.equal(round.placeWager('three', 1, 1), false);
  assert.equal(round.submit('one', 1, 'Зимняя песня'), false);
  assert.equal(round.startAudio(1), false);
  assert.equal(round.placeWager('two', 1, 4), true);
  assert.equal(round.placeWager('four', 1, 2), true);
  assert.equal(round.view().phase, 'audio-ready');
  assert.equal(round.startAudio(1), true);
  assert.equal(round.submit('three', 1, 'Другая песня'), true);
  assert.equal(round.submit('one', 1, 'Зимняя песня'), false);
  assert.equal(round.submit('two', 1, 'Зимняя песня!'), true);
  now += 20_000;
  assert.equal(round.view().phase, 'revealed');
  assert.deepEqual(
    round.view().wager?.results?.map(({ delta }) => delta),
    [-3, 4, -2],
  );
  assert.deepEqual(
    [...players.values()].map(({ score }) => score),
    [0, 9, 0, 2],
  );
  assert.equal(round.submit('four', 1, 'Зимняя песня'), false);
  assert.equal(round.advance('revealed', 1), true);

  const skipped = createVoiceRound(players, [song], () => now, 20, 3);
  assert.equal(skipped.advance('waiting', 0), true);
  assert.equal(skipped.placeWager('two', 1, 9), true);
  now += 20_000;
  assert.equal(skipped.view().phase, 'audio-ready');
  assert.equal(skipped.skipAudio(1), true);
  assert.deepEqual(
    skipped.view().wager?.results?.map(({ delta }) => delta),
    [0, 0, 0],
  );
  assert.equal(players.get('two')?.score, 9);
});
