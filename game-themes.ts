import { festiveSongs } from './public-domain-songs.ts';
import type { QuestionKind } from './question-kind.ts';
export type { QuestionKind } from './question-kind.ts';

export function isAudioQuestion(kind: QuestionKind | undefined) {
  return kind === 'backing-track' || kind === 'intro-song';
}

export interface GameQuestion {
  kind?: QuestionKind;
  line: string;
  answer: string;
  hint?: string;
  alternatives?: readonly string[];
  songId?: string;
  audioAssetId?: string;
  wrongWordIndex?: number;
}

export interface GameTheme {
  id: string;
  title: string;
  category: string;
  level?: string;
  durationSeconds: number;
  questions: readonly [GameQuestion, ...GameQuestion[]];
}

function listeningQuestion(song: (typeof festiveSongs)[number]): GameQuestion {
  return {
    kind: 'intro-song',
    line: 'Послушайте вступление и назовите песню.',
    answer: song.title,
    alternatives: song.alternatives,
    songId: song.id,
    audioAssetId: song.assets[0].id,
  };
}

export function roundStarts(questions: GameTheme['questions']) {
  return questions.flatMap((question, index) =>
    index === 0 ||
    (question.kind ?? 'missing-word') !==
      (questions[index - 1].kind ?? 'missing-word')
      ? [index]
      : [],
  );
}

const themes: readonly [GameTheme, ...GameTheme[]] = [
  {
    id: 'new-year-night',
    title: 'Новогодняя ночь',
    category: 'Праздники',
    durationSeconds: 30,
    questions: [
      {
        line: 'На Спасской башне в полночь двенадцать раз пробили ___',
        answer: 'куранты',
      },
      {
        line: 'В гирляндах и шарах весь вечер стояла нарядная ___',
        answer: 'ёлка',
      },
      {
        line: 'После полуночи над площадью рассыпался разноцветный ___',
        answer: 'салют',
        alternatives: ['фейерверк'],
      },
    ],
  },
  {
    id: 'new-year-holidays',
    title: 'Новогодние каникулы',
    category: 'Праздники',
    durationSeconds: 30,
    questions: [
      {
        line: 'Три снежных кома и нос-морковка — у дома вырос ___',
        answer: 'снеговик',
      },
      { line: 'На горку мы взяли деревянные ___', answer: 'санки' },
      {
        line: 'На варежку села белая звёздочка — маленькая ___',
        answer: 'снежинка',
      },
    ],
  },
  {
    id: 'new-year-emoji',
    title: 'Новогодние песни по эмодзи',
    category: 'Праздники',
    durationSeconds: 30,
    questions: [
      {
        kind: 'emoji-song',
        line: '5️⃣ ⏱️',
        answer: 'Пять минут',
        hint: 'До полуночи осталось совсем немного времени.',
        alternatives: ['5 минут'],
      },
      {
        kind: 'emoji-song',
        line: '3️⃣ ⚪ 🐎 ❄️',
        answer: 'Три белых коня',
        hint: 'В названии есть число, цвет и животные.',
        alternatives: ['3 белых коня'],
      },
      {
        kind: 'emoji-song',
        line: '🌲 👶 🎄',
        answer: 'В лесу родилась ёлочка',
        hint: 'Детская песня о дереве, которое нарядили к празднику.',
      },
    ],
  },
  {
    id: 'new-year-party',
    title: 'Новогоднее караоке',
    category: 'Праздники',
    level: 'Лёгкий',
    durationSeconds: 30,
    questions: [
      {
        kind: 'emoji-song',
        line: '5️⃣ ⏱️',
        answer: 'Пять минут',
        alternatives: ['5 минут'],
      },
      {
        kind: 'emoji-song',
        line: '🌲 👶 🎄',
        answer: 'В лесу родилась ёлочка',
      },
      listeningQuestion(festiveSongs[0]),
      listeningQuestion(festiveSongs[1]),
    ],
  },
  {
    id: 'winter-songs-medium',
    title: 'Зимняя фонотека',
    category: 'Праздники',
    level: 'Средний',
    durationSeconds: 25,
    questions: [
      {
        line: 'Silent night, ___ night',
        answer: 'holy',
        alternatives: ['холи'],
      },
      {
        line: 'Joy to the ___, the Lord is come',
        answer: 'world',
        alternatives: ['ворлд'],
      },
      {
        kind: 'word-substitution',
        line: 'Silent night, snowy night',
        wrongWordIndex: 2,
        answer: 'holy',
        alternatives: ['холи'],
      },
      listeningQuestion(festiveSongs[1]),
      listeningQuestion(festiveSongs[2]),
    ],
  },
  {
    id: 'winter-songs-expert',
    title: 'Праздничные мелодии',
    category: 'Праздники',
    level: 'Сложный',
    durationSeconds: 18,
    questions: [
      listeningQuestion(festiveSongs[2]),
      listeningQuestion(festiveSongs[1]),
      listeningQuestion(festiveSongs[0]),
      {
        kind: 'emoji-song',
        line: '3️⃣ ⚪ 🐎 ❄️',
        answer: 'Три белых коня',
        alternatives: ['3 белых коня'],
      },
      {
        kind: 'word-substitution',
        line: 'Joy to the snow, the Lord is come',
        wrongWordIndex: 3,
        answer: 'world',
        alternatives: ['ворлд'],
      },
    ],
  },
];

export const defaultTheme = themes[0];
export const findTheme = (id: string) =>
  themes.find((theme) => theme.id === id);
export const gamePresets = themes;
export const quickStartPresets = themes
  .filter(({ level }) => level)
  .map(({ id, title, questions, durationSeconds, level }) => ({
    id,
    title,
    questionCount: questions.length,
    durationSeconds,
    level,
    roundCount: roundStarts(questions).length,
  }));
