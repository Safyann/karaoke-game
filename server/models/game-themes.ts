import {
  classicEmoji,
  festiveEmoji,
  finaleEmoji,
  frostyWords,
  midnightWords,
  snowEmoji,
  winterWords,
} from './new-year-rounds.ts';
import type { QuestionKind } from '../../shared/game/question-kind.ts';
import type { SongSection } from '../../shared/game/song-section.ts';
export type { QuestionKind } from '../../shared/game/question-kind.ts';

export function isAudioQuestion(kind: QuestionKind | undefined) {
  return (
    kind === 'backing-track' ||
    kind === 'intro-song' ||
    kind === 'finish-chorus' ||
    kind === 'voice-volume' ||
    kind === 'sing-missing-word'
  );
}

export interface GameQuestion {
  kind?: QuestionKind;
  line: string;
  answer: string;
  hint?: string;
  alternatives?: readonly string[];
  choices?: readonly string[];
  songId?: string;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  wrongWordIndex?: number;
  songSection?: SongSection;
}

export interface GameTheme {
  id: string;
  title: string;
  category: string;
  ready?: true;
  durationSeconds: number;
  questions: readonly [GameQuestion, ...GameQuestion[]];
}

export function roundStarts(questions: GameTheme['questions']) {
  return questions.flatMap((question, index) =>
    index === 0 ||
    question.songSection === 'verse' ||
    question.kind === 'finish-chorus' ||
    question.kind === 'voice-volume' ||
    questions[index - 1].songSection === 'chorus' ||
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
    ready: true,
    durationSeconds: 30,
    questions: [
      ...classicEmoji,
      ...winterWords,
      ...festiveEmoji,
      ...midnightWords,
      ...finaleEmoji,
    ],
  },
  {
    id: 'winter-songs-medium',
    title: 'Зимняя фонотека',
    category: 'Праздники',
    ready: true,
    durationSeconds: 30,
    questions: [
      ...midnightWords,
      ...festiveEmoji,
      ...winterWords,
      ...snowEmoji,
      ...frostyWords,
      ...finaleEmoji,
    ],
  },
  {
    id: 'winter-songs-expert',
    title: 'Праздничные мелодии',
    category: 'Праздники',
    ready: true,
    durationSeconds: 30,
    questions: [
      ...snowEmoji,
      ...frostyWords,
      ...classicEmoji,
      ...midnightWords,
      ...festiveEmoji,
      ...winterWords,
      ...finaleEmoji,
    ],
  },
];

export const defaultTheme = themes[0];

export const gamePresets = themes;

export function describePresets(games: readonly GameTheme[]) {
  return games
    .filter(({ ready }) => ready)
    .map(({ id, title, questions, durationSeconds }) => ({
      id,
      title,
      durationSeconds,
      questionCount: questions.length,
      roundCount: roundStarts(questions).length,
      hasAudio: questions.some(({ kind }) => isAudioQuestion(kind)),
    }));
}
