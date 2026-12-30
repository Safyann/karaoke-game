import { hallOptionsSize } from '../../shared/game/hall-answer.ts';
import { maxBlitzExamples } from '../../shared/game/topic-blitz.ts';
import { bingoCardSize } from '../../shared/game/music-bingo.ts';
import { randomUUID } from 'node:crypto';
import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  maxAudioStartSeconds,
  maxGameQuestions,
  maxClueLength,
  maxReorderLineLength,
  maxReorderLines,
  maxSongSectionLength,
  minReorderLines,
  minReleaseYear,
  songGroupSize,
  maxGroupExplanationLength,
} from '../../shared/game/game-limits.ts';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesSongRecording,
  usesStagedPerformance,
  usesClipSequence,
} from '../../shared/game/question-kind.ts';
import {
  gamePresets,
  isAudioQuestion,
  reorderLinesPrompt,
  roundStarts,
  showsSongCreditsDuringPlay,
} from './game-themes.ts';
import type { GameTheme, GameQuestion } from './game-themes.ts';
import { getSong, listSongs } from './song-library.ts';
import { hasGameImage } from './game-images.ts';
import {
  isKaraokeQuestion,
  parseKaraokeLines,
} from '../../shared/game/karaoke-gaps.ts';
import {
  maxWordSearchLength,
  maxWordSearchSongs,
  minWordSearchSongs,
  wordSearchTitle,
} from '../../shared/game/word-search.ts';
import { wordAt } from '../../shared/game/word-parts.ts';
import type { SongClip } from '../../shared/game/song-clip.ts';
import { songClipLabel } from '../../shared/game/song-clip.ts';
import { artistMatchSize } from '../../shared/game/artist-match.ts';
import { timelineSize } from '../../shared/game/song-timeline.ts';

const storage =
  process.env.KARAOKE_GAMES_DIR ??
  fileURLToPath(new URL('../../data/games/', import.meta.url));
const gameId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
type GameDraft = Omit<GameTheme, 'id'>;

interface SavedGame extends GameTheme {
  revision: number;
}

const presetKaraokeTitles = {
  gaps: 'Караоке · Пропуски · 11 песен',
  substitution: 'Караоке · Замена слов · 11 песен',
};

let writeQueue = Promise.resolve();

export class GameValidationError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function isMissing(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

function isReleaseYear(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minReleaseYear &&
    value <= new Date().getFullYear()
  );
}

function parseSongClip(value: unknown): SongClip | undefined {
  if (!isRecord(value)) {
    return;
  }
  const songId = text(value.songId);
  const audioAssetId = text(value.audioAssetId);
  const { startSeconds, endSeconds } = value;
  if (
    !gameId.test(songId) ||
    !audioAssetId ||
    typeof startSeconds !== 'number' ||
    typeof endSeconds !== 'number' ||
    !Number.isFinite(startSeconds) ||
    !Number.isFinite(endSeconds) ||
    startSeconds < 0 ||
    endSeconds <= startSeconds ||
    endSeconds > maxAudioStartSeconds
  ) {
    return;
  }
  return { songId, audioAssetId, startSeconds, endSeconds };
}

function parseQuestion(value: unknown, index: number): GameQuestion {
  if (!isRecord(value)) {
    throw new GameValidationError(`Заполните задание ${index + 1}.`);
  }
  const line = text(value.line);
  const songId = text(value.songId);
  const kind = value.kind ?? 'missing-word';
  if (isKaraokeQuestion(kind)) {
    const lines = parseKaraokeLines(line, kind);
    const { audioStartSeconds, audioEndSeconds } = value;
    if (
      !gameId.test(songId) ||
      !lines ||
      typeof audioStartSeconds !== 'number' ||
      !Number.isFinite(audioStartSeconds) ||
      typeof audioEndSeconds !== 'number' ||
      !Number.isFinite(audioEndSeconds) ||
      audioStartSeconds < 0 ||
      audioEndSeconds <= audioStartSeconds ||
      audioEndSeconds > maxAudioStartSeconds ||
      lines[0][0].at < audioStartSeconds ||
      (lines.at(-1)?.at(-1)?.at ?? Infinity) >= audioEndSeconds
    ) {
      throw new GameValidationError(
        `Проверьте минусовку, границы фрагмента и разметку слов в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line,
      answer: '',
      songId,
      audioStartSeconds,
      audioEndSeconds,
    };
  }
  const songSection = value.songSection;
  const releaseYear = kind === 'guess-decade' ? value.releaseYear : undefined;
  const currentYear = new Date().getFullYear();
  if (kind === 'guess-decade' && !isReleaseYear(releaseYear)) {
    throw new GameValidationError(
      `Укажите год выпуска записи от ${minReleaseYear} до ${currentYear} в задании ${index + 1}.`,
    );
  }
  const decade =
    typeof releaseYear === 'number'
      ? releaseYear - (releaseYear % 10)
      : undefined;
  const answer = decade === undefined ? text(value.answer) : `${decade}-е`;
  if (kind === 'song-timeline') {
    const raw = Array.isArray(value.timeline) ? value.timeline : [];
    const timeline = raw.flatMap((entry: unknown) =>
      isRecord(entry) &&
      typeof entry.songId === 'string' &&
      gameId.test(entry.songId) &&
      isReleaseYear(entry.year)
        ? [{ songId: entry.songId, year: entry.year }]
        : [],
    );
    if (
      songSection !== undefined ||
      raw.length !== timelineSize ||
      timeline.length !== timelineSize ||
      new Set(timeline.map(({ songId }) => songId)).size !== timelineSize ||
      new Set(timeline.map(({ year }) => year)).size !== timelineSize
    ) {
      throw new GameValidationError(
        `Выберите три разные песни и укажите разные годы выпуска в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line: 'Расставьте песни от самой ранней к самой поздней.',
      answer: '',
      timeline: timeline.sort((first, second) => first.year - second.year),
    };
  }
  if (kind === 'song-moments') {
    const raw = Array.isArray(value.clips) ? value.clips : [];
    const clips = raw.map(parseSongClip).filter((clip) => clip !== undefined);
    const [first, second, third] = clips
      .map((clip, position) => ({
        ...clip,
        position,
      }))
      .sort((a, b) => a.startSeconds - b.startSeconds);
    if (
      songSection !== undefined ||
      raw.length !== 3 ||
      !first ||
      !second ||
      !third ||
      clips.some(
        (clip) =>
          clip.songId !== first.songId ||
          clip.audioAssetId !== first.audioAssetId,
      ) ||
      first.endSeconds > second.startSeconds ||
      second.endSeconds > third.startSeconds
    ) {
      throw new GameValidationError(
        `Укажите три непересекающихся фрагмента одной записи в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line: 'Послушайте три фрагмента и расставьте их от начала песни к финалу.',
      answer: [first, second, third]
        .map(({ position }) => songClipLabel(position))
        .join('\n'),
      clips,
    };
  }
  if (kind === 'music-bingo') {
    const clips = Array.isArray(value.clips)
      ? value.clips.flatMap((entry) => {
          const clip = parseSongClip(entry);
          return clip ? [clip] : [];
        })
      : [];
    if (
      !Array.isArray(value.clips) ||
      value.clips.length !== bingoCardSize ||
      clips.length !== bingoCardSize ||
      new Set(clips.map(({ songId }) => songId)).size !== bingoCardSize ||
      songSection !== undefined
    ) {
      throw new GameValidationError(
        `Выберите девять разных песен и укажите границы фрагментов в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line: 'Отмечайте услышанные песни. Соберите три в ряд, столбец или по диагонали.',
      answer: '',
      clips,
    };
  }
  if (usesClipSequence(kind)) {
    const clips = Array.isArray(value.clips) ? value.clips : [];
    const first = parseSongClip(clips[0]);
    const second = parseSongClip(clips[1]);
    if (
      songSection !== undefined ||
      clips.length !== 2 ||
      !first ||
      !second ||
      first.songId === second.songId
    ) {
      throw new GameValidationError(
        kind === 'original-cover'
          ? `Выберите оригинал и кавер из двух карточек и укажите границы фрагментов в задании ${index + 1}.`
          : `Выберите два фрагмента разных песен и укажите их границы в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line:
        kind === 'original-cover'
          ? 'Послушайте две версии и назовите песню.'
          : 'Послушайте два фрагмента и назовите обе песни.',
      answer: '',
      clips: [first, second],
    };
  }
  if (kind === 'hall-answer') {
    const { songIds, hallVoteCounts } = value;
    if (!line || line.length > 300 || songSection !== undefined) {
      throw new GameValidationError(
        `Укажите вопрос для зала в задании ${index + 1}.`,
      );
    }
    if (
      !Array.isArray(songIds) ||
      songIds.length !== hallOptionsSize ||
      new Set(songIds).size !== hallOptionsSize ||
      !songIds.every((id) => typeof id === 'string' && gameId.test(id))
    ) {
      throw new GameValidationError(
        `Выберите три разные песни в задании ${index + 1}.`,
      );
    }
    if (
      hallVoteCounts !== undefined &&
      (!Array.isArray(hallVoteCounts) ||
        hallVoteCounts.length !== hallOptionsSize ||
        !hallVoteCounts.every(
          (votes) =>
            typeof votes === 'number' &&
            Number.isSafeInteger(votes) &&
            votes >= 0,
        ) ||
        !hallVoteCounts.some((votes) => votes > 0) ||
        !Number.isSafeInteger(
          hallVoteCounts.reduce((sum, votes) => sum + votes, 0),
        ))
    ) {
      throw new GameValidationError(
        `Укажите число голосов за все три песни и хотя бы один голос в задании ${index + 1}.`,
      );
    }
    return {
      kind,
      line,
      answer: '',
      songIds,
      ...(hallVoteCounts !== undefined && { hallVoteCounts }),
    };
  }
  if (kind === 'topic-blitz') {
    const songIds: unknown = value.songIds ?? [];
    if (!line || line.length > 300 || songSection !== undefined) {
      throw new GameValidationError(
        `Укажите тему блица до 300 символов в задании ${index + 1}.`,
      );
    }
    if (
      !Array.isArray(songIds) ||
      songIds.length > maxBlitzExamples ||
      new Set(songIds).size !== songIds.length ||
      !songIds.every((id) => typeof id === 'string' && gameId.test(id))
    ) {
      throw new GameValidationError(
        `Для блица можно выбрать до трёх разных песен в задании ${index + 1}.`,
      );
    }
    return { kind, line, answer: '', songIds };
  }
  const isVolume = kind === 'voice-volume';
  const isPerformance = usesStagedPerformance(kind);
  const isEmotion = kind === 'sing-emotion';
  const isCreativeLine = kind === 'creative-line';
  const isAuction = kind === 'seconds-auction';
  const isWager = kind === 'final-wager';
  const isReordering = kind === 'reorder-lines';
  if (
    kind !== 'missing-word' &&
    kind !== 'sing-missing-word' &&
    kind !== 'emoji-song' &&
    kind !== 'song-paraphrase' &&
    kind !== 'guess-song-line' &&
    kind !== 'three-clues' &&
    kind !== 'pantomime' &&
    kind !== 'hum-song' &&
    kind !== 'picture-song' &&
    kind !== 'word-search' &&
    kind !== 'artist-match' &&
    kind !== 'song-common' &&
    kind !== 'backing-track' &&
    kind !== 'intro-song' &&
    !isAuction &&
    !isWager &&
    kind !== 'chorus-song' &&
    kind !== 'voice-only' &&
    kind !== 'finish-chorus' &&
    kind !== 'guess-artist' &&
    kind !== 'guess-decade' &&
    kind !== 'guess-film' &&
    kind !== 'next-line' &&
    kind !== 'odd-line' &&
    !isReordering &&
    kind !== 'word-substitution' &&
    !isVolume &&
    !isPerformance &&
    !isCreativeLine
  ) {
    throw new GameValidationError(`Выберите тип задания ${index + 1}.`);
  }
  if (
    songSection !== undefined &&
    ((songSection !== 'verse' && songSection !== 'chorus') ||
      (kind !== 'sing-missing-word' && kind !== 'word-substitution'))
  ) {
    throw new GameValidationError(
      `Проверьте часть песни в задании ${index + 1}.`,
    );
  }
  const lineLimit = songSection ? maxSongSectionLength : 300;
  if (songId && !gameId.test(songId)) {
    throw new GameValidationError('Выберите песню из фонотеки.');
  }
  let groupSongIds: string[] | undefined;
  const explanation = kind === 'song-common' ? text(value.explanation) : '';
  if (
    kind === 'song-common' &&
    (!explanation || explanation.length > maxGroupExplanationLength)
  ) {
    throw new GameValidationError(
      `Объясните общий признак в задании ${index + 1}.`,
    );
  }
  if (
    kind === 'word-search' ||
    kind === 'artist-match' ||
    kind === 'song-common'
  ) {
    const isMatch = kind === 'artist-match';
    const fixedSize = isMatch ? artistMatchSize : songGroupSize;
    const minSongs = kind === 'word-search' ? minWordSearchSongs : fixedSize;
    const maxSongs = kind === 'word-search' ? maxWordSearchSongs : fixedSize;
    const songIds: unknown = value.songIds;
    if (
      !Array.isArray(songIds) ||
      songIds.length < minSongs ||
      songIds.length > maxSongs ||
      new Set(songIds).size !== songIds.length ||
      !songIds.every((id) => typeof id === 'string' && gameId.test(id))
    ) {
      throw new GameValidationError(
        kind === 'word-search'
          ? `Для филворда в задании ${index + 1} выберите от ${minSongs} до ${maxSongs} разных песен.`
          : `Выберите ${fixedSize} разных песен для задания ${index + 1}.`,
      );
    }
    if (kind !== 'song-common') {
      return {
        kind,
        line: isMatch
          ? 'Выберите песню, затем её исполнителя.'
          : 'Найдите названия песен в сетке букв.',
        answer: '',
        songIds,
      };
    }
    groupSongIds = songIds;
  }
  if (isReordering) {
    const lines = answer.split(/\r?\n/u).map((verseLine) => verseLine.trim());
    if (
      lines.length < minReorderLines ||
      lines.length > maxReorderLines ||
      new Set(lines).size !== lines.length ||
      lines.some(
        (verseLine) => !verseLine || verseLine.length > maxReorderLineLength,
      )
    ) {
      throw new GameValidationError(
        `В задании ${index + 1} нужно ${minReorderLines}–${maxReorderLines} разных строк, до ${maxReorderLineLength} символов в каждой.`,
      );
    }
    return {
      kind,
      line: reorderLinesPrompt,
      answer: lines.join('\n'),
      ...(songId && { songId }),
    };
  }
  if (kind === 'hum-song' && !songId) {
    throw new GameValidationError(
      `Выберите песню из фонотеки для задания ${index + 1}.`,
    );
  }
  if (
    !isVolume &&
    !isPerformance &&
    !isCreativeLine &&
    !isAuction &&
    !isWager &&
    kind !== 'hum-song' &&
    (!answer || answer.length > 80)
  ) {
    throw new GameValidationError(
      `Укажите правильный ответ до 80 символов для задания ${index + 1}.`,
    );
  }
  if (isCreativeLine && (!line || line.length > lineLimit)) {
    throw new GameValidationError(
      `Добавьте тему для новой строчки в задании ${index + 1}, до ${lineLimit} символов.`,
    );
  }
  if (isEmotion && (!line || line.length > lineLimit)) {
    throw new GameValidationError(
      `Добавьте манеру исполнения в задании ${index + 1}, до ${lineLimit} символов.`,
    );
  }
  if (isVolume && (!line || line.length > maxSongSectionLength)) {
    throw new GameValidationError(
      `Добавьте текст для пения в задании ${index + 1}.`,
    );
  }
  if (kind === 'next-line' && (!line || line.length > lineLimit)) {
    throw new GameValidationError(
      `Добавьте начало куплета до ${lineLimit} символов в задании ${index + 1}.`,
    );
  }
  const imageId = text(value.imageId);
  if (
    kind === 'picture-song' &&
    (!imageId || !line || line.length > lineLimit)
  ) {
    throw new GameValidationError(
      `Для задания ${index + 1} нужны картинка и её описание до ${lineLimit} символов.`,
    );
  }
  const hint = text(value.hint);
  const finalHint = text(value.finalHint);
  const wrongWordIndex =
    typeof value.wrongWordIndex === 'number' ? value.wrongWordIndex : undefined;
  if (
    kind === 'word-substitution' &&
    (line.length > lineLimit || !wordAt(line, wrongWordIndex))
  ) {
    throw new GameValidationError(
      `Введите текст до ${lineLimit} символов и отметьте подменённое слово в задании ${index + 1}.`,
    );
  }
  if (kind === 'emoji-song') {
    const emojis = [...new Intl.Segmenter('ru').segment(line)]
      .map(({ segment }) => segment)
      .filter((segment) => segment.trim());
    if (
      line.length > 200 ||
      emojis.length < 2 ||
      emojis.length > 5 ||
      !emojis.every((emoji) =>
        /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20e3]/u.test(emoji),
      ) ||
      hint.length > 160
    ) {
      throw new GameValidationError(
        `В задании ${index + 1} нужен ребус из 2–5 эмодзи. Подсказка — до 160 символов.`,
      );
    }
  } else if (
    kind === 'song-paraphrase' &&
    (!line || line.length > lineLimit || !hint || hint.length > 160)
  ) {
    throw new GameValidationError(
      `Для задания ${index + 1} нужен пересказ до ${lineLimit} символов и подсказка до 160 символов.`,
    );
  } else if (
    kind === 'guess-song-line' &&
    (!line ||
      line.length > maxClueLength ||
      hint.length > maxClueLength ||
      /[\r\n]/u.test(line) ||
      /[\r\n]/u.test(hint))
  ) {
    throw new GameValidationError(
      `В задании ${index + 1} укажите строку песни и при желании следующую строку. Лимит каждой строки — ${maxClueLength} символов.`,
    );
  } else if (kind === 'three-clues') {
    const clues = [line, hint, finalHint];
    if (
      clues.some(
        (clue) => !clue || clue.length > maxClueLength || /[\r\n]/u.test(clue),
      ) ||
      new Set(clues.map((clue) => clue.toLocaleLowerCase('ru'))).size !== 3
    ) {
      throw new GameValidationError(
        `Для задания ${index + 1} нужны три разные подсказки до ${maxClueLength} символов каждая.`,
      );
    }
  } else if (
    (kind === 'missing-word' || kind === 'sing-missing-word') &&
    (line.length > lineLimit ||
      line.match(/_+/gu)?.filter((blank) => blank === '___').length !== 1)
  ) {
    throw new GameValidationError(
      `В задании ${index + 1} нужен текст до ${lineLimit} символов с одним пропуском ___.`,
    );
  }
  const alternatives: unknown = value.alternatives ?? [];
  if (
    !Array.isArray(alternatives) ||
    alternatives.length > 8 ||
    !alternatives.every(
      (alternative) =>
        typeof alternative === 'string' && alternative.trim().length <= 80,
    )
  ) {
    throw new GameValidationError(
      `Укажите до 8 вариантов ответа для задания ${index + 1}.`,
    );
  }
  if (
    (kind === 'backing-track' || kind === 'sing-missing-word' || isVolume) &&
    !songId
  ) {
    throw new GameValidationError(
      `Выберите песню с минусовкой для задания ${index + 1}.`,
    );
  }
  if (songSection && !songId) {
    throw new GameValidationError(`Выберите песню для задания ${index + 1}.`);
  }
  const audioStartSeconds = value.audioStartSeconds;
  const audioEndSeconds = value.audioEndSeconds;
  const isChorus = kind === 'finish-chorus';
  const playsClip = answersAfterClip(kind) || isPerformance;
  const usesRecording = usesSongRecording(kind);
  const hasChoices = usesAnswerChoices(kind);
  const choiceCount = kind === 'odd-line' ? 4 : 3;
  let choices = Array.isArray(value.choices) ? value.choices.map(text) : [];
  if (decade !== undefined) {
    const currentDecade = currentYear - (currentYear % 10);
    const firstDecade = Math.min(
      Math.max(minReleaseYear, decade - 10),
      currentDecade - 20,
    );
    choices = Array.from(
      { length: choiceCount },
      (_, step) => `${firstDecade + step * 10}-е`,
    );
  }
  if (
    hasChoices &&
    (choices.length !== choiceCount ||
      new Set(choices).size !== choices.length ||
      !choices.includes(answer) ||
      choices.some((choice) => !choice || choice.length > 80))
  ) {
    let message = 'нужны три разные строки, включая правильную.';
    if (kind === 'guess-artist') {
      message = 'нужны три разных исполнителя, включая правильного.';
    }
    if (kind === 'guess-film') {
      message = 'нужны три разных названия, включая правильное.';
    }
    if (kind === 'song-common') {
      message = 'нужны три разных признака, включая правильный.';
    }
    if (kind === 'odd-line') {
      message = 'нужны три разные строки куплета и одна лишняя.';
    }
    throw new GameValidationError(`Для задания ${index + 1} ${message}`);
  }
  const audioContinuationEndSeconds = value.audioContinuationEndSeconds;
  if (
    (playsClip ||
      isVolume ||
      (kind === 'sing-missing-word' &&
        (songSection || audioStartSeconds !== undefined))) &&
    (typeof audioStartSeconds !== 'number' ||
      !Number.isFinite(audioStartSeconds) ||
      audioStartSeconds < 0 ||
      audioStartSeconds > maxAudioStartSeconds)
  ) {
    throw new GameValidationError(
      `Укажите начало фрагмента в секундах в задании ${index + 1}.`,
    );
  }
  if (
    (playsClip ||
      isVolume ||
      (kind === 'sing-missing-word' &&
        (songSection || audioEndSeconds !== undefined))) &&
    (typeof audioEndSeconds !== 'number' ||
      typeof audioStartSeconds !== 'number' ||
      !Number.isFinite(audioEndSeconds) ||
      audioEndSeconds <= audioStartSeconds ||
      audioEndSeconds > maxAudioStartSeconds)
  ) {
    throw new GameValidationError(
      `Укажите конец фрагмента после его начала в задании ${index + 1}.`,
    );
  }
  if (
    (isVolume || isPerformance) &&
    (Number(audioEndSeconds) - Number(audioStartSeconds) < 6 ||
      Number(audioEndSeconds) - Number(audioStartSeconds) > 120)
  ) {
    throw new GameValidationError(
      `В задании ${index + 1} фрагмент для пения должен длиться от 6 до 120 секунд.`,
    );
  }
  if (
    isChorus &&
    (typeof audioContinuationEndSeconds !== 'number' ||
      typeof audioEndSeconds !== 'number' ||
      !Number.isFinite(audioContinuationEndSeconds) ||
      audioContinuationEndSeconds <= audioEndSeconds ||
      audioContinuationEndSeconds > maxAudioStartSeconds)
  ) {
    throw new GameValidationError(
      `Укажите конец продолжения в задании ${index + 1}.`,
    );
  }
  const audioAssetId = text(value.audioAssetId);
  if (usesRecording && (!songId || !audioAssetId)) {
    throw new GameValidationError(
      kind === 'voice-only'
        ? `Выберите вокальный фрагмент для задания ${index + 1}.`
        : `Выберите трек или отрывок для задания ${index + 1}.`,
    );
  }
  let prompt = line;
  if (kind === 'backing-track') {
    prompt = 'Послушайте минусовку и назовите песню.';
  }
  if (kind === 'intro-song') {
    prompt = 'Послушайте вступление и назовите песню.';
  }
  if (isWager) {
    prompt = 'Угадайте песню по фрагменту.';
  }
  if (isAuction) {
    prompt = 'За сколько секунд вы узнаете песню?';
  }
  if (kind === 'chorus-song') {
    prompt = 'Послушайте припев и назовите песню.';
  }
  if (kind === 'voice-only') {
    prompt = 'Послушайте вокальный фрагмент и назовите песню.';
  }
  if (isChorus) {
    prompt = 'Какую строку поют дальше?';
  }
  if (kind === 'guess-artist') {
    prompt = 'Кто исполняет этот фрагмент?';
  }
  if (kind === 'guess-decade') {
    prompt = 'В каком десятилетии вышла эта запись?';
  }
  if (kind === 'guess-film') {
    prompt = 'В каком фильме, мультфильме или сериале звучит эта песня?';
  }
  if (kind === 'song-common') {
    prompt = 'Выберите общий признак.';
  }
  if (kind === 'pantomime') {
    prompt = 'Угадайте песню по жестам.';
  }
  if (kind === 'hum-song') {
    prompt = 'Угадайте песню по мелодии.';
  }
  if (kind === 'sing-freeze') {
    prompt = 'Пойте под запись. Когда звук пропадёт, продолжайте про себя.';
  }
  if (kind === 'karaoke-relay') {
    prompt =
      'Пойте по очереди под запись. На середине фрагмента передайте ход.';
  }
  if (kind === 'odd-line') {
    prompt = 'Какая строка из другой песни?';
  }
  return {
    kind,
    line: prompt,
    answer:
      isVolume || isPerformance || isCreativeLine || isAuction || isWager
        ? ''
        : answer,
    ...(supportsTimedHint(kind) && hint && { hint }),
    ...(kind === 'three-clues' && { finalHint }),
    ...(kind === 'word-substitution' && { wrongWordIndex }),
    ...(usesRecording && { audioAssetId }),
    ...(typeof releaseYear === 'number' && { releaseYear }),
    ...((kind === 'sing-missing-word' || playsClip || isVolume) &&
      typeof audioStartSeconds === 'number' && { audioStartSeconds }),
    ...((kind === 'sing-missing-word' || playsClip || isVolume) &&
      typeof audioEndSeconds === 'number' && { audioEndSeconds }),
    ...(hasChoices && { choices }),
    ...(kind === 'picture-song' && { imageId }),
    ...(isChorus &&
      typeof audioContinuationEndSeconds === 'number' && {
        audioContinuationEndSeconds,
      }),
    ...(songSection && { songSection }),
    alternatives:
      hasChoices || isVolume || isPerformance || isCreativeLine
        ? []
        : [
            ...new Set(
              alternatives
                .map((alternative: string) => alternative.trim())
                .filter(Boolean),
            ),
          ],
    ...(songId && { songId }),
    ...(groupSongIds && { songIds: groupSongIds, explanation }),
  };
}

function validateSongRounds(questions: GameQuestion[]) {
  for (const [index, question] of questions.entries()) {
    if (!question.songSection) {
      continue;
    }
    if (
      question.songSection === 'chorus' &&
      questions[index - 1]?.songSection === 'verse'
    ) {
      continue;
    }
    const chorus = questions[index + 1];
    if (
      question.songSection !== 'verse' ||
      chorus?.songSection !== 'chorus' ||
      chorus.kind !== question.kind ||
      chorus.songId !== question.songId
    ) {
      throw new GameValidationError(
        'Песенный раунд должен состоять из куплета и припева одной песни.',
      );
    }
    if (
      question.kind === 'sing-missing-word' &&
      Number(chorus.audioStartSeconds) < Number(question.audioEndSeconds)
    ) {
      throw new GameValidationError(
        'Припев должен начинаться после окончания куплета.',
      );
    }
  }
}

async function attachSongData(questions: [GameQuestion, ...GameQuestion[]]) {
  const sources = new Set(
    questions.flatMap(({ songId }) => (songId ? [songId] : [])),
  );
  for (const id of sources) {
    const song = await getSong(id);
    if (!song) {
      throw new GameValidationError('Песня из фонотеки больше недоступна.');
    }
    for (const question of questions) {
      if (question.songId !== id) {
        continue;
      }
      if (showsSongCreditsDuringPlay(question.kind)) {
        question.songTitle = song.title;
        question.songArtist = song.artist;
      }
      if (
        question.kind === 'hum-song' ||
        question.kind === 'creative-line' ||
        question.kind === 'seconds-auction' ||
        question.kind === 'final-wager' ||
        usesStagedPerformance(question.kind)
      ) {
        question.answer = song.title;
        question.songArtist = song.artist;
      }
      if (!isAudioQuestion(question.kind)) {
        continue;
      }
      if (usesSongRecording(question.kind)) {
        const vocalsOnly = question.kind === 'voice-only';
        const asset = song.assets.find(
          ({ id: assetId, kind }) =>
            assetId === question.audioAssetId &&
            (vocalsOnly
              ? kind === 'vocal'
              : kind === 'track' || kind === 'excerpt'),
        );
        if (!asset) {
          throw new GameValidationError(
            vocalsOnly
              ? `Выберите вокальный фрагмент из карточки «${song.title}».`
              : `Выберите трек или отрывок из карточки «${song.title}».`,
          );
        }
        if (question.kind === 'guess-film') {
          question.songTitle = song.title;
        }
      } else {
        const backing = song.assets.find(({ kind }) => kind === 'backing');
        if (!backing) {
          throw new GameValidationError(
            `У песни «${song.title}» нет минусовки.`,
          );
        }
        question.audioAssetId = backing.id;
      }
    }
  }
}

export async function validateGame(
  data: Record<string, unknown>,
): Promise<GameDraft> {
  const title = text(data.title);
  const category = text(data.category);
  const { durationSeconds, questions } = data;
  if (!title || title.length > 120 || !category || category.length > 50) {
    throw new GameValidationError(
      'Укажите название до 120 символов и категорию до 50 символов.',
    );
  }
  if (
    typeof durationSeconds !== 'number' ||
    !Number.isInteger(durationSeconds) ||
    durationSeconds < 10 ||
    durationSeconds > 120
  ) {
    throw new GameValidationError(
      'На одно задание можно отвести от 10 до 120 секунд.',
    );
  }
  if (
    !Array.isArray(questions) ||
    questions.length < 1 ||
    questions.length > maxGameQuestions
  ) {
    throw new GameValidationError(
      `Добавьте от 1 до ${maxGameQuestions} заданий.`,
    );
  }
  const [first, ...rest] = questions.map(parseQuestion);
  const parsed: [GameQuestion, ...GameQuestion[]] = [first, ...rest];
  if (parsed.slice(0, -1).some(({ kind }) => kind === 'final-wager')) {
    throw new GameValidationError(
      'Поставьте финальную ставку последним заданием.',
    );
  }
  validateSongRounds(parsed);
  for (const [index, question] of parsed.entries()) {
    if (question.timeline) {
      const songs = await Promise.all(
        question.timeline.map(({ songId }) => getSong(songId)),
      );
      const labels = songs.map(
        (song) =>
          song &&
          [song.title, song.artist]
            .map((part) => part.replace(/\s+/gu, ' ').trim())
            .filter(Boolean)
            .join(' — '),
      );
      if (
        labels.some((label) => !label) ||
        new Set(labels.map((label) => wordSearchTitle(label ?? ''))).size !==
          timelineSize
      ) {
        throw new GameValidationError(
          `Проверьте, что в задании ${index + 1} выбраны три доступные записи с разными названиями или исполнителями.`,
        );
      }
      question.answer = labels.join('\n');
    }
    if (question.clips) {
      const songs = await Promise.all(
        question.clips.map(({ songId }) => getSong(songId)),
      );
      const titles = songs.map(
        (song) => song?.title.replace(/\s+/gu, ' ') ?? '',
      );
      const keys = titles.map(wordSearchTitle);
      if (
        !keys.every(Boolean) ||
        !question.clips.every(({ audioAssetId }, position) =>
          songs[position]?.assets.some(
            ({ id, kind }) =>
              id === audioAssetId && (kind === 'track' || kind === 'excerpt'),
          ),
        )
      ) {
        throw new GameValidationError(
          `Проверьте, что выбранные записи доступны в задании ${index + 1}.`,
        );
      }
      if (question.kind === 'music-bingo') {
        const labels = songs.map((song) => ({
          title: song?.title ?? '',
          artist: song?.artist ?? '',
        }));
        const recordingKeys = labels.map(({ title, artist }) =>
          [title, artist].map(wordSearchTitle).join('|'),
        );
        if (new Set(recordingKeys).size !== bingoCardSize) {
          throw new GameValidationError(
            `В бинго нужны девять разных песен в задании ${index + 1}.`,
          );
        }
        question.bingoSongs = labels;
      } else if (question.kind === 'song-moments') {
        question.songTitle = titles[0];
        question.songArtist = songs[0]?.artist;
      } else if (question.kind === 'original-cover') {
        const [original, cover] = songs.map((song) => song?.artist ?? '');
        if (
          !wordSearchTitle(original) ||
          !wordSearchTitle(cover) ||
          wordSearchTitle(original) === wordSearchTitle(cover)
        ) {
          throw new GameValidationError(
            `Укажите разных исполнителей оригинала и кавера в фонотеке для задания ${index + 1}.`,
          );
        }
        question.answer = titles[0];
        question.recordingArtists = [original, cover];
      } else {
        if (keys[0] === keys[1]) {
          throw new GameValidationError(
            `Выберите песни с разными названиями в задании ${index + 1}.`,
          );
        }
        question.answer = titles.join('\n');
      }
    }
    if (question.imageId && !(await hasGameImage(question.imageId))) {
      throw new GameValidationError(
        `Картинка для задания ${index + 1} недоступна. Загрузите её снова.`,
      );
    }
    if (question.songIds) {
      const songs = await Promise.all(question.songIds.map(getSong));
      const titles = songs.map((song) => song?.title ?? '');
      const words = titles.map(wordSearchTitle);
      if (question.kind === 'hall-answer') {
        const labels = songs.flatMap((song) =>
          song?.title ? [{ title: song.title, artist: song.artist }] : [],
        );
        if (
          labels.length !== hallOptionsSize ||
          new Set(
            labels.map(({ title, artist }) =>
              [title, artist].map(wordSearchTitle).join('|'),
            ),
          ).size !== hallOptionsSize
        ) {
          throw new GameValidationError(
            `В задании ${index + 1} нужны три разные песни из фонотеки.`,
          );
        }
        question.hallSongs = labels;
        continue;
      }
      if (question.kind === 'topic-blitz') {
        question.blitzExamples = songs.flatMap((song) =>
          song?.title ? [{ title: song.title, artist: song.artist }] : [],
        );
        if (question.blitzExamples.length !== question.songIds.length) {
          throw new GameValidationError(
            `Песня для примера в задании ${index + 1} больше недоступна.`,
          );
        }
        continue;
      }
      if (question.kind === 'song-common') {
        const group = songs.flatMap((song) =>
          song?.title && song.artist
            ? [{ title: song.title, artist: song.artist }]
            : [],
        );
        const recordings = group.map(({ title, artist }) =>
          [wordSearchTitle(title), wordSearchTitle(artist)].join('|'),
        );
        if (
          group.length !== songGroupSize ||
          new Set(recordings).size !== songGroupSize
        ) {
          throw new GameValidationError(
            `Проверьте, что выбраны три разные записи с названиями и исполнителями в задании ${index + 1}.`,
          );
        }
        question.songGroup = group;
        continue;
      }
      if (question.kind === 'artist-match') {
        const artists = songs.map((song) => song?.artist ?? '');
        const keys = artists.map(wordSearchTitle);
        if (
          !words.every(Boolean) ||
          new Set(words).size !== titles.length ||
          !keys.every(Boolean) ||
          new Set(keys).size !== artists.length
        ) {
          throw new GameValidationError(
            `Для задания ${index + 1} нужны песни с разными названиями и исполнителями.`,
          );
        }
        question.artistPairs = titles.map((title, position) => ({
          title,
          artist: artists[position],
        }));
        continue;
      }
      if (
        new Set(words).size !== titles.length ||
        words.some(
          (word) =>
            [...word].length < 2 || [...word].length > maxWordSearchLength,
        )
      ) {
        throw new GameValidationError(
          `В филворде задания ${index + 1} нужны разные доступные песни с названиями от 2 до ${maxWordSearchLength} букв и цифр.`,
        );
      }
      question.answer = titles.join('\n');
    }
  }
  await attachSongData(parsed);
  return { title, category, durationSeconds, questions: parsed };
}

async function fillSavedSongCredits(game: SavedGame) {
  const songs = new Map<string, ReturnType<typeof getSong>>();
  await Promise.all(
    game.questions.map(async (question) => {
      const { kind } = question;
      const songId =
        kind === 'song-moments' ? question.clips?.[0]?.songId : question.songId;
      if (
        !songId ||
        !showsSongCreditsDuringPlay(kind) ||
        (question.songTitle !== undefined && question.songArtist !== undefined)
      ) {
        return;
      }
      if (!songs.has(songId)) {
        songs.set(songId, getSong(songId));
      }
      const song = await songs.get(songId);
      if (song) {
        question.songTitle ??= song.title;
        question.songArtist ??= song.artist;
      }
    }),
  );
  return game;
}

export async function readGame(id: string): Promise<SavedGame | null> {
  if (!gameId.test(id)) {
    return null;
  }
  try {
    const game = JSON.parse(
      await readFile(join(storage, `${id}.json`), 'utf8'),
    ) as SavedGame;
    return fillSavedSongCredits(game);
  } catch (error) {
    if (isMissing(error)) {
      return null;
    }
    if (error instanceof SyntaxError) {
      console.error(`Повреждён файл игры ${id}: ${error.message}`);
      return null;
    }
    throw error;
  }
}

export async function listCustomGames() {
  const files = await readdir(storage).catch((error: unknown) => {
    if (isMissing(error)) {
      return [];
    }
    throw error;
  });
  const games = await Promise.all(
    files
      .filter((file) => file.endsWith('.json'))
      .map((file) => readGame(file.slice(0, -5))),
  );
  return games
    .filter((game) => game !== null)
    .sort((a, b) => a.title.localeCompare(b.title, 'ru'));
}

function presetKaraokePairs(
  games: readonly SavedGame[],
  songs: Awaited<ReturnType<typeof listSongs>>,
) {
  const gaps = games.find(({ title }) => title === presetKaraokeTitles.gaps);
  const substitution = games.find(
    ({ title }) => title === presetKaraokeTitles.substitution,
  );
  const substitutionsBySong = new Map(
    substitution?.questions
      .filter(({ kind }) => kind === 'karaoke-substitution')
      .map((question) => [question.songId, question]),
  );
  const backingBySong = new Map(
    songs.flatMap(({ id, assets }) => {
      const backing = assets.find(({ kind }) => kind === 'backing');
      return backing ? [[id, backing.id] as const] : [];
    }),
  );
  const pairs = new Map<
    string,
    { gaps: GameQuestion; substitution: GameQuestion }
  >();
  for (const question of gaps?.questions ?? []) {
    const { songId, kind } = question;
    if (kind !== 'karaoke-gaps' || !songId || pairs.has(songId)) {
      continue;
    }
    const audioAssetId = backingBySong.get(songId);
    const replacement = substitutionsBySong.get(songId);
    if (audioAssetId && replacement) {
      pairs.set(songId, {
        gaps: { ...question, audioAssetId },
        substitution: { ...replacement, audioAssetId },
      });
    }
  }
  return [...pairs.values()];
}

export async function loadPresets(
  customGames?: readonly SavedGame[],
): Promise<readonly GameTheme[]> {
  const [songs, games] = await Promise.all([
    listSongs(),
    customGames ?? listCustomGames(),
  ]);
  const karaoke = presetKaraokePairs(games, songs);
  const audio = songs.flatMap((song): GameQuestion[] => {
    const asset =
      song.assets.find(({ kind }) => kind === 'track') ??
      song.assets.find(({ kind }) => kind === 'excerpt');
    return asset
      ? [
          {
            kind: 'intro-song',
            line: 'Послушайте вступление и назовите песню.',
            answer: song.title,
            songId: song.id,
            audioAssetId: asset.id,
          },
        ]
      : [];
  });
  let nextSong = 0;
  let nextKaraokeSong = 0;
  return gamePresets.map((game) => {
    if (!game.ready) {
      return game;
    }
    const [first, ...rest] = game.questions;
    let questions: GameTheme['questions'] = game.questions;
    if (karaoke.length) {
      const songsPerRound = Math.min(5, karaoke.length);
      const firstSong = nextKaraokeSong;
      nextKaraokeSong += songsPerRound;
      questions = [
        first,
        ...rest.flatMap((question, index) => {
          const mode =
            question.kind === 'missing-word'
              ? 'gaps'
              : question.kind === 'word-substitution'
                ? 'substitution'
                : undefined;
          if (!mode) {
            return question;
          }
          if (game.questions[index].kind === question.kind) {
            return [];
          }
          const offset = mode === 'substitution' ? songsPerRound : 0;
          return Array.from({ length: songsPerRound }, (_, position) => ({
            ...karaoke[(firstSong + offset + position) % karaoke.length][mode],
            ...(position > 0 && { continuesKaraokeRound: true as const }),
          }));
        }),
      ];
    }
    const finaleStart = roundStarts(questions).at(-1);
    if (finaleStart && audio.length >= questions.length - finaleStart) {
      questions = [
        first,
        ...questions.slice(1, finaleStart),
        ...questions
          .slice(finaleStart)
          .map(() => audio[nextSong++ % audio.length]),
      ];
    }
    return questions === game.questions ? game : { ...game, questions };
  });
}

export function listGameOptions(
  presets: readonly GameTheme[],
  customGames: readonly SavedGame[],
) {
  const usesKaraoke = presets.some(({ questions }) =>
    questions.some(({ kind }) => isKaraokeQuestion(kind)),
  );
  const games = customGames.filter(
    ({ title }) =>
      !usesKaraoke || !Object.values(presetKaraokeTitles).includes(title),
  );
  return [...presets, ...games].map(({ id, title, category }) => ({
    id,
    title,
    category,
  }));
}

export function saveGame(
  draft: GameDraft,
  edit?: { id: string; revision: number },
) {
  const job = writeQueue.then(async () => {
    const current = edit ? await readGame(edit.id) : null;
    if (edit && (!current || edit.revision !== current.revision)) {
      return null;
    }
    const id = current?.id ?? randomUUID();
    const game: SavedGame = {
      ...draft,
      id,
      revision: (current?.revision ?? 0) + 1,
    };
    await mkdir(storage, { recursive: true });
    const temporary = join(storage, `${id}.${randomUUID()}.tmp`);
    try {
      await writeFile(temporary, JSON.stringify(game, null, 2), { flag: 'wx' });
      await rename(temporary, join(storage, `${id}.json`));
    } finally {
      await rm(temporary, { force: true });
    }
    return game;
  });
  writeQueue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}
