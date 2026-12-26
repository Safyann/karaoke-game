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
  maxSongSectionLength,
} from '../../shared/game/game-limits.ts';
import { gamePresets, isAudioQuestion, roundStarts } from './game-themes.ts';
import type { GameTheme, GameQuestion } from './game-themes.ts';
import { getSong, listSongs } from './song-library.ts';
import { wordAt } from '../../shared/game/word-parts.ts';

const storage =
  process.env.KARAOKE_GAMES_DIR ??
  fileURLToPath(new URL('../../data/games/', import.meta.url));
const gameId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
type GameDraft = Omit<GameTheme, 'id'>;

interface SavedGame extends GameTheme {
  revision: number;
}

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

function parseQuestion(value: unknown, index: number): GameQuestion {
  if (!isRecord(value))
    throw new GameValidationError(`Заполните задание ${index + 1}.`);
  const line = text(value.line);
  const answer = text(value.answer);
  const kind = value.kind ?? 'missing-word';
  const songSection = value.songSection;
  const isVolume = kind === 'voice-volume';
  if (
    kind !== 'missing-word' &&
    kind !== 'sing-missing-word' &&
    kind !== 'emoji-song' &&
    kind !== 'backing-track' &&
    kind !== 'intro-song' &&
    kind !== 'finish-chorus' &&
    kind !== 'word-substitution' &&
    !isVolume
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
  if (!isVolume && (!answer || answer.length > 80)) {
    throw new GameValidationError(
      `Укажите правильный ответ до 80 символов для задания ${index + 1}.`,
    );
  }
  if (isVolume && (!line || line.length > maxSongSectionLength)) {
    throw new GameValidationError(
      `Добавьте текст для пения в задании ${index + 1}.`,
    );
  }
  const hint = text(value.hint);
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
  const songId = text(value.songId);
  if (
    (kind === 'backing-track' || kind === 'sing-missing-word' || isVolume) &&
    !songId
  ) {
    throw new GameValidationError(
      `Выберите песню с минусовкой для задания ${index + 1}.`,
    );
  }
  if (songSection && !songId)
    throw new GameValidationError(`Выберите песню для задания ${index + 1}.`);
  const audioStartSeconds = value.audioStartSeconds;
  const audioEndSeconds = value.audioEndSeconds;
  const isChorus = kind === 'finish-chorus';
  const choices = Array.isArray(value.choices) ? value.choices.map(text) : [];
  if (
    isChorus &&
    (choices.length !== 3 ||
      new Set(choices).size !== choices.length ||
      !choices.includes(answer) ||
      choices.some((choice) => !choice || choice.length > 80))
  ) {
    throw new GameValidationError(
      `Для задания ${index + 1} нужны три разные строки, включая правильную.`,
    );
  }
  const audioContinuationEndSeconds = value.audioContinuationEndSeconds;
  if (
    (isChorus ||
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
    (isChorus ||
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
    isVolume &&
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
  if ((kind === 'intro-song' || isChorus) && (!songId || !audioAssetId)) {
    throw new GameValidationError(
      `Выберите трек или отрывок для задания ${index + 1}.`,
    );
  }
  if (songId && !gameId.test(songId))
    throw new GameValidationError('Выберите песню из фонотеки.');
  return {
    kind,
    line:
      kind === 'backing-track'
        ? 'Послушайте минусовку и назовите песню.'
        : kind === 'intro-song'
          ? 'Послушайте вступление и назовите песню.'
          : isChorus
            ? 'Какую строку поют дальше?'
            : line,
    answer: isVolume ? '' : answer,
    ...(kind === 'emoji-song' && hint && { hint }),
    ...(kind === 'word-substitution' && { wrongWordIndex }),
    ...((kind === 'intro-song' || isChorus) && { audioAssetId }),
    ...((kind === 'sing-missing-word' || isChorus || isVolume) &&
      typeof audioStartSeconds === 'number' && { audioStartSeconds }),
    ...((kind === 'sing-missing-word' || isChorus || isVolume) &&
      typeof audioEndSeconds === 'number' && { audioEndSeconds }),
    ...(isChorus &&
      typeof audioContinuationEndSeconds === 'number' && {
        choices,
        audioContinuationEndSeconds,
      }),
    ...(songSection && { songSection }),
    alternatives:
      isChorus || isVolume
        ? []
        : [
            ...new Set(
              alternatives
                .map((alternative: string) => alternative.trim())
                .filter(Boolean),
            ),
          ],
    ...(songId && { songId }),
  };
}

function validateSongRounds(questions: GameQuestion[]) {
  for (const [index, question] of questions.entries()) {
    if (!question.songSection) continue;
    if (
      question.songSection === 'chorus' &&
      questions[index - 1]?.songSection === 'verse'
    )
      continue;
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

async function attachAudio(questions: [GameQuestion, ...GameQuestion[]]) {
  const sources = new Set(
    questions.flatMap(({ songId }) => (songId ? [songId] : [])),
  );
  for (const id of sources) {
    const song = await getSong(id);
    if (!song)
      throw new GameValidationError('Песня из фонотеки больше недоступна.');
    for (const question of questions) {
      if (!isAudioQuestion(question.kind) || question.songId !== id) continue;
      if (question.kind === 'intro-song' || question.kind === 'finish-chorus') {
        const asset = song.assets.find(
          ({ id: assetId, kind }) =>
            assetId === question.audioAssetId &&
            (kind === 'track' || kind === 'excerpt'),
        );
        if (!asset)
          throw new GameValidationError(
            `Выберите трек или отрывок из карточки «${song.title}».`,
          );
      } else {
        const backing = song.assets.find(({ kind }) => kind === 'backing');
        if (!backing)
          throw new GameValidationError(
            `У песни «${song.title}» нет минусовки.`,
          );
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
  validateSongRounds(parsed);
  await attachAudio(parsed);
  return { title, category, durationSeconds, questions: parsed };
}

export async function readGame(id: string): Promise<SavedGame | null> {
  if (!gameId.test(id)) return null;
  try {
    return JSON.parse(
      await readFile(join(storage, `${id}.json`), 'utf8'),
    ) as SavedGame;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export async function listCustomGames() {
  const files = await readdir(storage).catch((error: unknown) => {
    if (isMissing(error)) return [];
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

export async function loadPresets(): Promise<readonly GameTheme[]> {
  const songs = await listSongs();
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
  return gamePresets.map((game) => {
    if (!game.ready || !audio.length) return game;
    const finaleStart = roundStarts(game.questions).at(-1);
    if (!finaleStart) return game;
    const [firstQuestion, ...remainingQuestions] = game.questions;
    return {
      ...game,
      questions: [
        firstQuestion,
        ...remainingQuestions.slice(0, finaleStart - 1),
        ...audio.slice(0, 3),
      ],
    };
  });
}

export async function listGameOptions(presets: readonly GameTheme[]) {
  return [...presets, ...(await listCustomGames())].map(
    ({ id, title, category }) => ({ id, title, category }),
  );
}

export function saveGame(
  draft: GameDraft,
  edit?: { id: string; revision: number },
) {
  const job = writeQueue.then(async () => {
    const current = edit ? await readGame(edit.id) : null;
    if (edit && (!current || edit.revision !== current.revision)) return null;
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
