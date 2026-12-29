import {
  classicEmoji,
  festiveEmoji,
  holidayGaps,
  holidayNextLines,
  holidayParaphrases,
  holidaySongLines,
  holidaySubstitutions,
  newYearGaps,
  newYearNextLines,
  newYearParaphrases,
  newYearSongLines,
  newYearSubstitutions,
  snowEmoji,
  winterGaps,
  winterOddLines,
  winterSubstitutions,
  winterThreeClues,
  winterVerseOrder,
} from './new-year-rounds.ts';
export { reorderLinesPrompt } from './new-year-rounds.ts';
import type { QuestionKind } from '../../shared/game/question-kind.ts';
import {
  usesSongRecording,
  usesClipSequence,
  usesLivePerformer,
  usesStagedPerformance,
} from '../../shared/game/question-kind.ts';
import type { SongClip } from '../../shared/game/song-clip.ts';
import type { ArtistPair } from '../../shared/game/artist-match.ts';
import type { TimelineSource } from '../../shared/game/song-timeline.ts';
import type { SongSection } from '../../shared/game/song-section.ts';
import { isKaraokeQuestion } from '../../shared/game/karaoke-gaps.ts';
export type { QuestionKind } from '../../shared/game/question-kind.ts';

export function isAudioQuestion(kind: QuestionKind | undefined) {
  return (
    kind === 'backing-track' ||
    usesSongRecording(kind) ||
    usesClipSequence(kind) ||
    kind === 'voice-volume' ||
    isKaraokeQuestion(kind) ||
    kind === 'sing-missing-word'
  );
}

export interface GameQuestion {
  kind?: QuestionKind;
  line: string;
  answer: string;
  hint?: string;
  finalHint?: string;
  alternatives?: readonly string[];
  choices?: readonly string[];
  imageId?: string;
  songId?: string;
  songIds?: readonly string[];
  artistPairs?: readonly ArtistPair[];
  songGroup?: readonly ArtistPair[];
  bingoSongs?: readonly ArtistPair[];
  blitzExamples?: readonly ArtistPair[];
  hallSongs?: readonly ArtistPair[];
  hallVoteCounts?: readonly number[];
  explanation?: string;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  clips?: readonly SongClip[];
  songTitle?: string;
  songArtist?: string;
  releaseYear?: number;
  timeline?: readonly TimelineSource[];
  recordingArtists?: readonly [string, string];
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

export function roundStarts(
  questions: GameTheme['questions'],
  separateTeamTurns = false,
) {
  return questions.flatMap((question, index) =>
    index === 0 ||
    question.songSection === 'verse' ||
    question.kind === 'music-bingo' ||
    question.kind === 'topic-blitz' ||
    question.kind === 'hall-answer' ||
    question.kind === 'final-wager' ||
    question.kind === 'finish-chorus' ||
    question.kind === 'voice-volume' ||
    isKaraokeQuestion(question.kind) ||
    usesStagedPerformance(question.kind) ||
    (separateTeamTurns &&
      (usesLivePerformer(question.kind) ||
        question.kind === 'song-timeline' ||
        question.kind === 'song-common' ||
        question.kind === 'creative-line')) ||
    questions[index - 1].songSection === 'chorus' ||
    (question.kind ?? 'missing-word') !==
      (questions[index - 1].kind ?? 'missing-word')
      ? [index]
      : [],
  );
}

// Готовые сценарии собраны из блоков по пять заданий одного типа, поэтому
// каждый раунд — минимум пять заданий, а в песенных раундах «Пропуски» и
// «Замена слов» — куплет с припевом и пять разных пропусков или замен. В
// каждом сценарии шесть раундов: при трёх командах каждая получает по два
// хода, а время на ответ 60, 90 или 120 секунд даёт 30, 45 или 60 минут.
// «Новогоднее караоке» (30 минут) — эмодзи, пропуски, замена слов, следующая
// строка, пересказ и строка из песни; «Зимняя фонотека» (45 минут) — эмодзи,
// пропуски, замена слов, три подсказки, лишняя строка и порядок строк;
// «Праздничные мелодии» (60 минут) — эмодзи, пропуски, замена слов, строка из
// песни, пересказ и следующая строка.

const themes: readonly [GameTheme, ...GameTheme[]] = [
  {
    id: 'new-year-night',
    title: 'Новогодняя ночь',
    category: 'Праздники',
    durationSeconds: 30,
    questions: [
      {
        line: 'Пять ___',
        answer: 'минут',
      },
      {
        line: '___ новогодняя',
        answer: 'ёлка',
      },
      {
        line: '___ январская вьюга',
        answer: 'звенит',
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
        line: 'Новогодние ___',
        answer: 'игрушки',
      },
      { line: 'Кабы не было ___', answer: 'зимы' },
      {
        line: 'Новогодняя ___',
        answer: 'колыбельная',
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
    id: 'new-year-paraphrases',
    title: 'Песня своими словами · Новый год',
    category: 'Праздники',
    durationSeconds: 30,
    questions: [
      {
        kind: 'song-paraphrase',
        line: 'До полуночи времени хватит разве что на чай, а ведущая уверена, что за этот срок можно успеть помириться и начать новую жизнь.',
        answer: 'Пять минут',
        hint: 'Название звучит как длительность короткого перерыва.',
        alternatives: ['5 минут'],
      },
      {
        kind: 'song-paraphrase',
        line: 'Зима организовала службу доставки. Вместо курьеров у неё лошади, а посылка — пассажир, которого везут сквозь снег.',
        answer: 'Три белых коня',
        hint: 'Лошадей столько же, сколько зимних месяцев.',
        alternatives: ['3 белых коня'],
      },
      {
        kind: 'song-paraphrase',
        line: 'Дерево годами живёт среди диких зверей, а потом меняет лес на карьеру главного украшения детского праздника.',
        answer: 'В лесу родилась ёлочка',
        hint: 'Название рассказывает, где началась жизнь дерева.',
      },
    ],
  },
  {
    id: 'new-year-party',
    title: 'Новогоднее караоке',
    category: 'Праздники',
    ready: true,
    durationSeconds: 60,
    questions: [
      ...classicEmoji,
      ...newYearGaps,
      ...newYearSubstitutions,
      ...newYearNextLines,
      ...newYearParaphrases,
      ...newYearSongLines,
    ],
  },
  {
    id: 'winter-songs-medium',
    title: 'Зимняя фонотека',
    category: 'Праздники',
    ready: true,
    durationSeconds: 90,
    questions: [
      ...snowEmoji,
      ...winterGaps,
      ...winterSubstitutions,
      ...winterThreeClues,
      ...winterOddLines,
      ...winterVerseOrder,
    ],
  },
  {
    id: 'winter-songs-expert',
    title: 'Праздничные мелодии',
    category: 'Праздники',
    ready: true,
    durationSeconds: 120,
    questions: [
      ...festiveEmoji,
      ...holidayGaps,
      ...holidaySubstitutions,
      ...holidaySongLines,
      ...holidayParaphrases,
      ...holidayNextLines,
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
