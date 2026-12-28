import { hallOptionsSize } from '../../../../shared/game/hall-answer';
import { maxBlitzExamples } from '../../../../shared/game/topic-blitz';
import { bingoCardSize } from '../../../../shared/game/music-bingo';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  maxAudioStartSeconds,
  maxGameQuestions,
  maxClueLength,
  maxReorderAnswerLength,
  maxReorderLineLength,
  maxReorderLines,
  maxSongSectionLength,
  minReorderLines,
  minReleaseYear,
  songGroupSize,
  maxGroupExplanationLength,
} from '../../../../shared/game/game-limits';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesSongRecording,
  usesStagedPerformance,
  usesClipSequence,
} from '../../../../shared/game/question-kind';
import { songSectionLabels } from '../../../../shared/game/song-section';
import type { SongSection } from '../../../../shared/game/song-section';
import {
  maxWordSearchLength,
  maxWordSearchSongs,
  minWordSearchSongs,
  wordSearchTitle,
} from '../../../../shared/game/word-search';
import {
  gameImageUrl,
  saveGame,
  uploadGameImage,
} from '../../../entities/game';
import type {
  GameDraft,
  QuestionKind,
  SavedGame,
} from '../../../entities/game';
import type { Song } from '../../../entities/song';
import { audioUrl } from '../../../entities/song';
import type { SongClip } from '../../../../shared/game/song-clip';
import { songClipLabel } from '../../../../shared/game/song-clip';
import { artistMatchSize } from '../../../../shared/game/artist-match';
import { timelineSize } from '../../../../shared/game/song-timeline';
import type { TimelineSource } from '../../../../shared/game/song-timeline';
import { Button, Field, WordLine } from '../../../shared/ui';
import styles from './EditGameForm.module.css';

interface QuestionFields {
  id: string;
  kind: QuestionKind;
  line: string;
  answer: string;
  alternatives: string;
  choices: string;
  imageId?: string;
  imageFile?: File;
  songId: string;
  songIds?: readonly string[];
  hallVoteCounts?: readonly (number | null)[];
  explanation?: string;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  releaseYear?: number;
  timeline?: readonly TimelineSource[];
  clips?: readonly SongClip[];
  hint: string;
  finalHint: string;
  wrongWordIndex?: number;
  songSection?: SongSection;
}

type SongRoundKind = 'sing-missing-word' | 'word-substitution';

function blankQuestion(): QuestionFields {
  return {
    id: crypto.randomUUID(),
    kind: 'sing-missing-word',
    line: '',
    answer: '',
    alternatives: '',
    choices: '',
    songId: '',
    hint: '',
    finalHint: '',
  };
}

function recordingFiles(song?: Song, vocalsOnly = false) {
  return (
    song?.assets.filter(({ kind }) =>
      vocalsOnly ? kind === 'vocal' : kind === 'track' || kind === 'excerpt',
    ) ?? []
  );
}

function emptyClip(moments = false): SongClip {
  return {
    songId: '',
    audioAssetId: '',
    startSeconds: moments ? NaN : 0,
    endSeconds: moments ? NaN : 8,
  };
}

interface QuestionFormProps {
  question: QuestionFields;
  index: number;
  songs: Song[];
  canRemove: boolean;
  onChange: (change: Partial<QuestionFields>) => void;
  onRemove: () => void;
}

function QuestionForm({
  question,
  index,
  songs,
  canRemove,
  onChange,
  onRemove,
}: QuestionFormProps) {
  const song = songs.find(({ id }) => id === question.songId);
  const isEmoji = question.kind === 'emoji-song';
  const isParaphrase = question.kind === 'song-paraphrase';
  const isLyricQuiz = question.kind === 'guess-song-line';
  const isThreeClues = question.kind === 'three-clues';
  const isPantomime = question.kind === 'pantomime';
  const isHumming = question.kind === 'hum-song';
  const isRelay = question.kind === 'karaoke-relay';
  const isFreeze = question.kind === 'sing-freeze';
  const isEmotion = question.kind === 'sing-emotion';
  const isCreativeLine = question.kind === 'creative-line';
  const isAuction = question.kind === 'seconds-auction';
  const isPerformance = usesStagedPerformance(question.kind);
  const isPicture = question.kind === 'picture-song';
  const isWordSearch = question.kind === 'word-search';
  const isArtistMatch = question.kind === 'artist-match';
  const isSongCommon = question.kind === 'song-common';
  const isTopicBlitz = question.kind === 'topic-blitz';
  const isHall = question.kind === 'hall-answer';
  const isTimeline = question.kind === 'song-timeline';
  const usesSongList =
    isWordSearch ||
    isArtistMatch ||
    isTimeline ||
    isSongCommon ||
    isTopicBlitz ||
    isHall;
  const fixedSize = isArtistMatch ? artistMatchSize : songGroupSize;
  let minSelectedSongs = isWordSearch ? minWordSearchSongs : fixedSize;
  if (isTopicBlitz) minSelectedSongs = 0;
  let maxSelectedSongs = isWordSearch ? maxWordSearchSongs : fixedSize;
  if (isTopicBlitz) maxSelectedSongs = maxBlitzExamples;
  if (isHall) minSelectedSongs = maxSelectedSongs = hallOptionsSize;
  const isOriginalCover = question.kind === 'original-cover';
  const isSongMoments = question.kind === 'song-moments';
  const isBingo = question.kind === 'music-bingo';
  const hasClipSequence = usesClipSequence(question.kind);
  const clipCount = isBingo ? bingoCardSize : isSongMoments ? 3 : 2;
  const clipPositions = Array.from(
    { length: clipCount },
    (_, position) => position,
  );
  const selectableSongs = songs.filter(({ title, artist }) => {
    if (isTopicBlitz || isHall) return Boolean(wordSearchTitle(title));
    if (isArtistMatch || isSongCommon)
      return Boolean(
        wordSearchTitle(title) && artist && wordSearchTitle(artist),
      );
    if (!isWordSearch) return false;
    const length = [...wordSearchTitle(title)].length;
    return length >= 2 && length <= maxWordSearchLength;
  });
  const guessesLinkedTitle =
    isLyricQuiz || isThreeClues || isPantomime || isPicture;
  const isNextLine = question.kind === 'next-line';
  const isReordering = question.kind === 'reorder-lines';
  const isOddLine = question.kind === 'odd-line';
  const hasChoices = usesAnswerChoices(question.kind);
  const hasTimedHint = supportsTimedHint(question.kind);
  const isSinging = question.kind === 'sing-missing-word';
  const isVolume = question.kind === 'voice-volume';
  const isBacking = question.kind === 'backing-track' || isSinging || isVolume;
  const isChorus = question.kind === 'finish-chorus';
  const isArtist = question.kind === 'guess-artist';
  const isDecade = question.kind === 'guess-decade';
  const isFilm = question.kind === 'guess-film';
  const isVocal = question.kind === 'voice-only';
  const playsClip = answersAfterClip(question.kind) || isPerformance;
  const usesRecording = usesSongRecording(question.kind);
  const isAudio = isBacking || usesRecording;
  const isSubstitution = question.kind === 'word-substitution';
  const defaultSongAnswer = isArtist ? song?.artist : song?.title;
  let questionLineLabel = 'Строка с пропуском ___';
  if (isSubstitution) questionLineLabel = 'Строка с подменённым словом';
  if (isTopicBlitz) questionLineLabel = 'Тема блица';
  if (isHall) questionLineLabel = 'Вопрос для зала';
  if (isCreativeLine) questionLineLabel = 'Тема новой строчки';
  if (isEmotion) questionLineLabel = 'Манера исполнения';
  if (isEmoji) questionLineLabel = 'Ребус из эмодзи';
  if (isParaphrase) questionLineLabel = 'Шуточный пересказ песни';
  if (isLyricQuiz) questionLineLabel = 'Строка, по которой нужно узнать песню';
  if (isThreeClues) questionLineLabel = 'Первая подсказка';
  if (isPicture) questionLineLabel = 'Описание картинки для игроков';
  let questionLineLimit = 300;
  if (isEmoji) questionLineLimit = 200;
  if (isLyricQuiz || isThreeClues) questionLineLimit = maxClueLength;
  let hintLabel = 'Подсказка на середине таймера';
  if (isLyricQuiz) hintLabel = 'Следующая строка для подсказки';
  if (isThreeClues) hintLabel = 'Вторая подсказка';
  let correctAnswerLabel = 'Правильный ответ';
  if (isSubstitution || isSinging) correctAnswerLabel = 'Правильное слово';
  if (hasTimedHint || isPantomime || isPicture || (isAudio && !isSinging))
    correctAnswerLabel = 'Название песни';
  if (hasChoices) correctAnswerLabel = 'Правильная следующая строка';
  if (isArtist) correctAnswerLabel = 'Правильный исполнитель';
  if (isFilm)
    correctAnswerLabel = 'Правильное название фильма, мультфильма или сериала';
  if (isSongCommon) correctAnswerLabel = 'Общий признак';
  if (isOddLine) correctAnswerLabel = 'Лишняя строка из другой песни';
  let choicesLabel = 'Допустимые варианты, каждый с новой строки';
  if (hasChoices)
    choicesLabel = 'Три варианта, включая правильный, каждый с новой строки';
  if (isArtist)
    choicesLabel =
      'Три исполнителя, включая правильного, каждый с новой строки';
  if (isFilm)
    choicesLabel = 'Три названия, включая правильное, каждое с новой строки';
  if (isSongCommon)
    choicesLabel = 'Три признака, включая правильный, каждый с новой строки';
  if (isOddLine)
    choicesLabel = 'Три строки исходного куплета в правильном порядке';
  let clipEndLabel = 'Конец в минусовке, секунды';
  if (playsClip) clipEndLabel = 'Конец фрагмента, секунды';
  if (isChorus) clipEndLabel = 'Пауза перед ответом, секунды';
  let songFieldLabel = 'Песня из фонотеки';
  if (isBacking) songFieldLabel = 'Песня с минусовкой';
  if (usesRecording) songFieldLabel = 'Песня с треком или отрывком';
  if (isVocal) songFieldLabel = 'Песня с вокальным фрагментом';
  let recordingLabel = 'Запись для вступления';
  if (playsClip) recordingLabel = 'Запись с вокалом';
  if (isFilm) recordingLabel = 'Запись для задания';
  if (isVocal) recordingLabel = 'Вокальный фрагмент';
  const section = question.songSection;
  const backingAudio = useRef<HTMLAudioElement>(null);
  const previewAsset = playsClip
    ? recordingFiles(song, isVocal).find(
        ({ id }) => id === question.audioAssetId,
      )
    : song?.assets.find(({ kind }) => kind === 'backing');
  const backingSongs = songs.filter(({ assets }) =>
    assets.some(({ kind }) => kind === 'backing'),
  );
  const recordingSongs = songs.filter(
    (entry) => recordingFiles(entry, isVocal).length > 0,
  );
  const availableSongs = isBacking
    ? backingSongs
    : usesRecording
      ? recordingSongs
      : songs;

  function changeKind(kind: string) {
    if (kind === 'hall-answer') {
      onChange({
        kind,
        songId: '',
        line: '',
        answer: '',
        hallVoteCounts: undefined,
      });
      return;
    }
    if (kind === 'topic-blitz') {
      onChange({ kind, songId: '', line: '', answer: '' });
      return;
    }
    if (kind === 'song-common') {
      onChange({ kind, songId: '', answer: '', choices: '' });
      return;
    }
    if (kind === 'song-timeline') {
      onChange({ kind, songId: '', answer: '' });
      return;
    }
    if (usesClipSequence(kind)) {
      const count =
        kind === 'music-bingo'
          ? bingoCardSize
          : kind === 'song-moments'
            ? 3
            : 2;
      onChange({
        kind,
        songId: '',
        answer: '',
        clips: Array.from({ length: count }, () =>
          emptyClip(kind === 'song-moments'),
        ),
      });
      return;
    }
    if (
      kind === 'backing-track' ||
      kind === 'intro-song' ||
      kind === 'seconds-auction' ||
      usesStagedPerformance(kind) ||
      kind === 'creative-line' ||
      kind === 'chorus-song' ||
      kind === 'voice-only' ||
      kind === 'finish-chorus' ||
      kind === 'guess-artist' ||
      kind === 'guess-decade' ||
      kind === 'guess-film' ||
      kind === 'voice-volume' ||
      kind === 'sing-missing-word'
    ) {
      const needsRecording = usesSongRecording(kind);
      const needsVocal = kind === 'voice-only';
      const candidates = needsRecording
        ? songs.filter((entry) => recordingFiles(entry, needsVocal).length > 0)
        : backingSongs;
      const selected = candidates.find(({ id }) => id === question.songId);
      let answer = question.answer;
      if (
        kind === 'sing-missing-word' ||
        kind === 'finish-chorus' ||
        kind === 'voice-volume'
      ) {
        if (isAudio && !isSinging && !isChorus && answer === defaultSongAnswer)
          answer = '';
      } else if (kind === 'guess-artist') {
        answer = selected?.artist ?? '';
      } else if (kind === 'guess-film') {
        answer = '';
      } else if (kind === 'chorus-song' || kind === 'voice-only') {
        answer = selected?.title ?? '';
      } else if (!answer || isSinging || isChorus || isVolume || isArtist) {
        answer = selected?.title ?? '';
      }
      onChange({
        kind,
        songId: selected?.id ?? '',
        audioAssetId: needsRecording
          ? recordingFiles(selected, needsVocal)[0]?.id
          : undefined,
        answer,
        ...((kind === 'sing-emotion' || kind === 'creative-line') && {
          line: '',
        }),
        ...(kind === 'guess-film' && { choices: '' }),
        releaseYear: undefined,
      });
    } else if (
      kind === 'emoji-song' ||
      kind === 'song-paraphrase' ||
      kind === 'guess-song-line' ||
      kind === 'three-clues' ||
      kind === 'pantomime' ||
      kind === 'hum-song' ||
      kind === 'picture-song' ||
      kind === 'word-search' ||
      kind === 'artist-match' ||
      kind === 'next-line' ||
      kind === 'odd-line' ||
      kind === 'reorder-lines' ||
      kind === 'missing-word' ||
      kind === 'word-substitution'
    ) {
      onChange({
        kind,
        ...((kind === 'guess-song-line' ||
          kind === 'three-clues' ||
          kind === 'pantomime' ||
          kind === 'picture-song') &&
          song && { answer: song.title }),
      });
    }
  }

  function changeSong(songId: string) {
    const selected = availableSongs.find(({ id }) => id === songId);
    const defaultAnswer = isArtist ? selected?.artist : selected?.title;
    if (isFilm) {
      onChange({
        songId,
        audioAssetId: recordingFiles(selected)[0]?.id,
        answer: '',
        choices: '',
      });
      return;
    }
    onChange({
      songId,
      ...(isDecade && { releaseYear: undefined }),
      audioAssetId: usesRecording
        ? recordingFiles(selected, isVocal)[0]?.id
        : undefined,
      answer:
        (isAudio || guessesLinkedTitle) &&
        !isSinging &&
        !isChorus &&
        !isVolume &&
        (!question.answer || question.answer === defaultSongAnswer)
          ? (defaultAnswer ?? '')
          : question.answer,
    });
  }

  function changeClip(position: number, change: Partial<SongClip>) {
    const changingSource = isSongMoments && change.audioAssetId !== undefined;
    const clips = clipPositions.map((index) => {
      if (changingSource) {
        return {
          ...emptyClip(true),
          songId: change.songId ?? '',
          audioAssetId: change.audioAssetId ?? '',
        };
      }
      const clip = question.clips?.[index] ?? emptyClip(isSongMoments);
      return index === position ? { ...clip, ...change } : clip;
    });
    onChange({ clips });
  }

  return (
    <fieldset className={styles.question}>
      <legend>
        {section
          ? `${isSinging ? 'Пропуски' : 'Замена слов'} · ${songSectionLabels[section]}`
          : `Задание ${index + 1}`}
      </legend>
      {!section && (
        <label className={styles.field}>
          Тип задания
          <select
            value={question.kind}
            onChange={(event) => changeKind(event.currentTarget.value)}
          >
            <option value="sing-missing-word">Пропой пропущенное слово</option>
            <option value="missing-word">Пропуск в разминке</option>
            <option value="emoji-song">Угадай песню по эмодзи</option>
            <option value="song-paraphrase">Песня своими словами</option>
            <option value="guess-song-line">Угадай по строке</option>
            <option value="three-clues">Три подсказки</option>
            <option value="pantomime">Песенная пантомима</option>
            <option value="hum-song">Напой без слов</option>
            <option value="karaoke-relay">Караоке-эстафета</option>
            <option value="sing-freeze">Пой и замри</option>
            <option value="sing-emotion">Спой с эмоцией</option>
            <option value="creative-line">Придумай свою строчку</option>
            <option value="picture-song">Картина вместо названия</option>
            <option value="word-search">Песенный филворд</option>
            <option value="music-bingo">Музыкальное бинго</option>
            <option value="topic-blitz">Блиц по теме</option>
            <option value="hall-answer">Угадай ответ зала</option>
            <option value="artist-match">Найди пару</option>
            <option value="backing-track">Угадай песню по минусовке</option>
            <option value="intro-song">Угадай по вступлению</option>
            <option value="seconds-auction">Аукцион секунд</option>
            <option value="chorus-song">С места припева</option>
            <option value="voice-only">Только голос</option>
            <option value="song-pair">Две песни подряд</option>
            <option value="original-cover">Оригинал и кавер</option>
            <option value="song-moments">Одна песня, три момента</option>
            <option value="finish-chorus">Допой припев</option>
            <option value="guess-artist">Кто поёт?</option>
            <option value="guess-decade">Из какого десятилетия?</option>
            <option value="guess-film">Из какого фильма?</option>
            <option value="song-common">Что их объединяет?</option>
            <option value="song-timeline">Музыкальная хронология</option>
            <option value="next-line">Следующая строка</option>
            <option value="reorder-lines">Перепутанные строки</option>
            <option value="odd-line">Лишняя строка</option>
            <option value="voice-volume">Голосовой регулятор</option>
            <option value="word-substitution">Слово-подмена</option>
          </select>
        </label>
      )}
      {section !== 'chorus' && !usesSongList && !hasClipSequence && (
        <label className={styles.field}>
          {songFieldLabel}
          <select
            required={isAudio || isHumming || Boolean(section)}
            value={question.songId}
            onChange={(event) => changeSong(event.currentTarget.value)}
          >
            <option value="">
              {isAudio || isHumming || section ? 'Выберите песню' : 'Без песни'}
            </option>
            {availableSongs.map(({ id, title, artist }) => (
              <option key={id} value={id}>
                {title}
                {artist ? ` · ${artist}` : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {isSongMoments && (
        <p>
          Выберите одну запись и укажите три фрагмента в порядке
          воспроизведения. Перемешайте начало, середину и финал.
        </p>
      )}
      {hasClipSequence &&
        clipPositions.map((position) => {
          const clip = question.clips?.[position] ?? emptyClip(isSongMoments);
          const selected = recordingSongs.find(({ id }) => id === clip.songId);
          const otherSongs = isSongMoments
            ? []
            : (question.clips
                ?.filter((_, index) => index !== position)
                .map(({ songId }) => songId) ?? []);
          const showSource = !isSongMoments || position === 0;
          const label = isOriginalCover
            ? position === 0
              ? 'Оригинал'
              : 'Кавер'
            : songClipLabel(position);
          return (
            <fieldset key={position} className={styles.question}>
              <legend>{label}</legend>
              {showSource && (
                <label className={styles.field}>
                  {isOriginalCover
                    ? `Запись песни · ${label.toLowerCase()}`
                    : isSongMoments || isBingo
                      ? 'Песня'
                      : position === 0
                        ? 'Первая песня'
                        : 'Вторая песня'}
                  <select
                    required
                    value={clip.songId}
                    onChange={(event) => {
                      const songId = event.currentTarget.value;
                      const song = recordingSongs.find(
                        ({ id }) => id === songId,
                      );
                      changeClip(position, {
                        ...emptyClip(),
                        songId,
                        audioAssetId: recordingFiles(song)[0]?.id ?? '',
                      });
                    }}
                  >
                    <option value="">Выберите песню</option>
                    {recordingSongs.map(({ id, title, artist }) => (
                      <option
                        key={id}
                        value={id}
                        disabled={otherSongs.includes(id)}
                      >
                        {title}
                        {artist ? ` · ${artist}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {showSource && selected && (
                <>
                  <label className={styles.field}>
                    Запись
                    <select
                      required
                      value={clip.audioAssetId}
                      onChange={(event) =>
                        changeClip(position, {
                          ...emptyClip(),
                          songId: clip.songId,
                          audioAssetId: event.currentTarget.value,
                        })
                      }
                    >
                      {recordingFiles(selected).map(({ id, name }) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </label>
                  {clip.audioAssetId && (
                    <audio
                      controls
                      preload="metadata"
                      src={audioUrl(selected.id, clip.audioAssetId)}
                      aria-label={`Прослушать «${selected.title}»`}
                    />
                  )}
                </>
              )}
              {(['startSeconds', 'endSeconds'] as const).map((key) => (
                <Field
                  key={key}
                  id={`clip-${question.id}-${position}-${key}`}
                  label={
                    key === 'startSeconds'
                      ? 'Начало фрагмента, секунды'
                      : 'Конец фрагмента, секунды'
                  }
                  type="number"
                  min={0}
                  max={maxAudioStartSeconds}
                  step="0.1"
                  required
                  value={Number.isFinite(clip[key]) ? clip[key] : ''}
                  onChange={(event) =>
                    changeClip(position, {
                      [key]: event.currentTarget.valueAsNumber,
                    })
                  }
                />
              ))}
            </fieldset>
          );
        })}
      {(isWordSearch ||
        isArtistMatch ||
        isSongCommon ||
        isTopicBlitz ||
        isHall) && (
        <>
          <p>
            {isArtistMatch
              ? 'Выберите три песни с разными исполнителями.'
              : isTopicBlitz
                ? 'Добавьте до трёх примеров из фонотеки для ведущего.'
                : `Выберите от ${minSelectedSongs} до ${maxSelectedSongs} песен из фонотеки.`}
          </p>
          {Array.from({ length: maxSelectedSongs }, (_, position) => (
            <label key={position} className={styles.field}>
              Песня {position + 1}
              <select
                required={position < minSelectedSongs}
                value={question.songIds?.[position] ?? ''}
                onChange={(event) => {
                  const selected = event.currentTarget.value;
                  onChange({
                    ...(isHall && {
                      hallVoteCounts: question.hallVoteCounts?.map(
                        (count, index) => (index === position ? null : count),
                      ),
                    }),
                    songIds: Array.from(
                      { length: maxSelectedSongs },
                      (_, index) =>
                        index === position
                          ? selected
                          : (question.songIds?.[index] ?? ''),
                    ),
                  });
                }}
              >
                <option value="">Выберите песню</option>
                {selectableSongs.map(({ id, title, artist }) => (
                  <option
                    key={id}
                    value={id}
                    disabled={question.songIds?.some(
                      (selected, index) =>
                        selected === id && index !== position,
                    )}
                  >
                    {title}
                    {artist ? ` · ${artist}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </>
      )}
      {isHall && (
        <details>
          <summary>Результаты заранее проведённого опроса</summary>
          <p>Оставьте поля пустыми, чтобы провести опрос перед угадыванием.</p>
          {Array.from({ length: hallOptionsSize }, (_, position) => (
            <Field
              key={position}
              id={`hall-votes-${question.id}-${position}`}
              label={`Голосов за песню ${position + 1}`}
              type="number"
              min={0}
              step={1}
              value={question.hallVoteCounts?.[position] ?? ''}
              onChange={(event) => {
                const count =
                  event.currentTarget.value === ''
                    ? null
                    : event.currentTarget.valueAsNumber;
                onChange({
                  hallVoteCounts: Array.from(
                    { length: hallOptionsSize },
                    (_, index) =>
                      index === position
                        ? count
                        : (question.hallVoteCounts?.[index] ?? null),
                  ),
                });
              }}
            />
          ))}
        </details>
      )}
      {isTimeline &&
        Array.from({ length: timelineSize }, (_, position) => {
          const recording = question.timeline?.[position];
          function changeRecording(change: Partial<TimelineSource>) {
            onChange({
              timeline: Array.from({ length: timelineSize }, (_, index) => {
                const entry = question.timeline?.[index] ?? {
                  songId: '',
                  year: NaN,
                };
                return index === position ? { ...entry, ...change } : entry;
              }),
            });
          }
          return (
            <fieldset key={position} className={styles.question}>
              <legend>Запись {position + 1}</legend>
              <label className={styles.field}>
                Песня
                <select
                  required
                  value={recording?.songId ?? ''}
                  onChange={(event) =>
                    changeRecording({
                      songId: event.currentTarget.value,
                      year: NaN,
                    })
                  }
                >
                  <option value="">Выберите песню</option>
                  {songs.map(({ id, title, artist }) => (
                    <option
                      key={id}
                      value={id}
                      disabled={question.timeline?.some(
                        (entry, index) =>
                          index !== position && entry.songId === id,
                      )}
                    >
                      {title}
                      {artist ? ` · ${artist}` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <Field
                id={`timeline-year-${question.id}-${position}`}
                label="Год выпуска"
                type="number"
                min={minReleaseYear}
                max={new Date().getFullYear()}
                step={1}
                required
                value={
                  recording && Number.isFinite(recording.year)
                    ? recording.year
                    : ''
                }
                onChange={(event) =>
                  changeRecording({ year: event.currentTarget.valueAsNumber })
                }
              />
            </fieldset>
          );
        })}
      {isBacking && backingSongs.length === 0 && (
        <p>Сначала добавьте песню с минусовкой в фонотеку.</p>
      )}
      {usesRecording && recordingSongs.length === 0 && (
        <p>
          {isVocal
            ? 'Сначала добавьте вокальный фрагмент в фонотеку.'
            : 'Сначала добавьте трек или отрывок в фонотеку.'}
        </p>
      )}
      {usesRecording && song && (
        <label className={styles.field}>
          {recordingLabel}
          <select
            required
            value={question.audioAssetId ?? ''}
            onChange={(event) =>
              onChange({
                audioAssetId: event.currentTarget.value,
                ...(isDecade && { releaseYear: undefined }),
              })
            }
          >
            <option value="">Выберите запись</option>
            {recordingFiles(song, isVocal).map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(!isAudio || isSinging || isChorus || isVolume) && song?.lyrics && (
        <details>
          <summary>Посмотреть текст песни</summary>
          <p className={styles.lyrics}>{song.lyrics}</p>
        </details>
      )}
      {(section || isVolume) && (
        <label className={styles.field} htmlFor={`line-${question.id}`}>
          {isVolume
            ? 'Текст для пения'
            : isSubstitution
              ? 'Текст с подменённым словом'
              : 'Текст с пропуском ___'}
          <textarea
            id={`line-${question.id}`}
            rows={5}
            maxLength={maxSongSectionLength}
            required
            value={question.line}
            onChange={(event) =>
              onChange({
                line: event.currentTarget.value,
                wrongWordIndex: undefined,
              })
            }
          />
        </label>
      )}
      {isAuction && (
        <p>Фрагмент начинается с начала записи. Длину выбирают игроки.</p>
      )}
      {isFreeze && <p>Звук пропадёт на среднюю треть фрагмента.</p>}
      {isRelay && (
        <p>Передача хода происходит на середине выбранного фрагмента.</p>
      )}
      {!hasClipSequence &&
        ((section && isSinging) || playsClip || isVolume) && (
          <>
            {song && previewAsset && (
              <audio
                ref={backingAudio}
                controls
                preload="metadata"
                src={audioUrl(song.id, previewAsset.id)}
                aria-label={`Прослушать «${song.title}»`}
              />
            )}
            <Field
              id={`audio-start-${question.id}`}
              label={
                playsClip
                  ? 'Начало фрагмента, секунды'
                  : 'Начало в минусовке, секунды'
              }
              type="number"
              min={0}
              max={maxAudioStartSeconds}
              step="0.1"
              required
              value={question.audioStartSeconds ?? ''}
              onChange={(event) =>
                onChange({
                  audioStartSeconds: event.currentTarget.value
                    ? event.currentTarget.valueAsNumber
                    : undefined,
                })
              }
            />
            {song && previewAsset && (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  if (backingAudio.current)
                    onChange({
                      audioStartSeconds:
                        Math.round(backingAudio.current.currentTime * 10) / 10,
                    });
                }}
              >
                Поставить начало по плееру
              </button>
            )}
            <Field
              id={`audio-end-${question.id}`}
              label={clipEndLabel}
              type="number"
              min={0}
              max={maxAudioStartSeconds}
              step="0.1"
              required
              value={question.audioEndSeconds ?? ''}
              onChange={(event) =>
                onChange({
                  audioEndSeconds: event.currentTarget.value
                    ? event.currentTarget.valueAsNumber
                    : undefined,
                })
              }
            />
            {song && previewAsset && (
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  if (backingAudio.current)
                    onChange({
                      audioEndSeconds:
                        Math.round(backingAudio.current.currentTime * 10) / 10,
                    });
                }}
              >
                {isChorus
                  ? 'Поставить паузу по плееру'
                  : 'Поставить конец по плееру'}
              </button>
            )}
            {isChorus && (
              <Field
                id={`audio-continuation-end-${question.id}`}
                label="Конец продолжения, секунды"
                type="number"
                min={0}
                max={maxAudioStartSeconds}
                step="0.1"
                required
                value={question.audioContinuationEndSeconds ?? ''}
                onChange={(event) =>
                  onChange({
                    audioContinuationEndSeconds: event.currentTarget.value
                      ? event.currentTarget.valueAsNumber
                      : undefined,
                  })
                }
              />
            )}
          </>
        )}
      {isNextLine && (
        <label className={styles.field}>
          Начало куплета
          <textarea
            rows={3}
            maxLength={300}
            required
            value={question.line}
            onChange={(event) => onChange({ line: event.currentTarget.value })}
          />
        </label>
      )}
      {isPicture && (
        <>
          {question.imageId && !question.imageFile && (
            <img
              className={styles.picturePreview}
              src={gameImageUrl(question.imageId)}
              alt={question.line}
            />
          )}
          <label className={styles.field}>
            Картинка для задания
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required={!question.imageId}
              onChange={(event) =>
                onChange({ imageFile: event.currentTarget.files?.[0] })
              }
            />
            <small>PNG, JPEG или WebP до 4 МБ.</small>
          </label>
        </>
      )}
      {!section &&
        !isNextLine &&
        !isReordering &&
        !isOddLine &&
        !isPantomime &&
        !isHumming &&
        (!usesSongList || isTopicBlitz || isHall) &&
        !hasClipSequence &&
        (!isAudio || isSinging || isEmotion || isCreativeLine) && (
          <Field
            id={`line-${question.id}`}
            maxLength={questionLineLimit}
            required
            label={questionLineLabel}
            placeholder={isEmoji ? '5️⃣ ⏱️' : undefined}
            value={question.line}
            onChange={(event) =>
              onChange({
                line: event.currentTarget.value,
                wrongWordIndex: undefined,
              })
            }
          />
        )}
      {isSubstitution && question.line.trim() && (
        <>
          <p>Отметьте подменённое слово в тексте.</p>
          <WordLine
            line={question.line}
            selected={question.wrongWordIndex}
            onSelect={(wrongWordIndex) => onChange({ wrongWordIndex })}
          />
        </>
      )}
      {isReordering && (
        <label className={styles.field}>
          Строки куплета в правильном порядке
          <textarea
            rows={maxReorderLines}
            maxLength={maxReorderAnswerLength}
            required
            value={question.answer}
            onChange={(event) =>
              onChange({ answer: event.currentTarget.value })
            }
          />
          <small>
            От {minReorderLines} до {maxReorderLines} разных строк, до{' '}
            {maxReorderLineLength} символов в каждой.
          </small>
        </label>
      )}
      {isDecade && (
        <Field
          id={`release-year-${question.id}`}
          label="Год выпуска записи"
          type="number"
          min={minReleaseYear}
          max={new Date().getFullYear()}
          step={1}
          required
          value={question.releaseYear ?? ''}
          onChange={(event) =>
            onChange({
              releaseYear: event.currentTarget.value
                ? event.currentTarget.valueAsNumber
                : undefined,
            })
          }
        />
      )}
      {!isVolume &&
        !isPerformance &&
        !isCreativeLine &&
        !isAuction &&
        !isReordering &&
        (!usesSongList || isSongCommon) &&
        !hasClipSequence &&
        !isHumming &&
        !isDecade && (
          <Field
            id={`answer-${question.id}`}
            maxLength={80}
            required
            label={correctAnswerLabel}
            value={question.answer}
            onChange={(event) =>
              onChange({ answer: event.currentTarget.value })
            }
          />
        )}
      {hasTimedHint && (
        <Field
          id={`hint-${question.id}`}
          maxLength={maxClueLength}
          required={isParaphrase || isThreeClues}
          label={hintLabel}
          value={question.hint}
          onChange={(event) => onChange({ hint: event.currentTarget.value })}
        />
      )}
      {isThreeClues && (
        <Field
          id={`final-hint-${question.id}`}
          maxLength={maxClueLength}
          required
          label="Третья подсказка"
          value={question.finalHint}
          onChange={(event) =>
            onChange({ finalHint: event.currentTarget.value })
          }
        />
      )}
      {!isVolume &&
        !isPerformance &&
        !isCreativeLine &&
        !isReordering &&
        (!usesSongList || isSongCommon) &&
        !hasClipSequence &&
        !isDecade && (
          <label className={styles.field}>
            {choicesLabel}
            <textarea
              rows={hasChoices ? 3 : 2}
              maxLength={650}
              required={hasChoices}
              value={hasChoices ? question.choices : question.alternatives}
              onChange={(event) =>
                onChange(
                  hasChoices
                    ? { choices: event.currentTarget.value }
                    : { alternatives: event.currentTarget.value },
                )
              }
            />
          </label>
        )}
      {isSongCommon && (
        <label className={styles.field}>
          Объяснение после ответа
          <textarea
            rows={3}
            maxLength={maxGroupExplanationLength}
            required
            value={question.explanation ?? ''}
            onChange={(event) =>
              onChange({ explanation: event.currentTarget.value })
            }
          />
        </label>
      )}
      {canRemove && (
        <button className={styles.secondary} type="button" onClick={onRemove}>
          {section ? 'Убрать куплет и припев' : `Убрать задание ${index + 1}`}
        </button>
      )}
    </fieldset>
  );
}

interface EditGameFormProps {
  draft?: GameDraft;
  edited?: SavedGame;
  songs: Song[];
  onSaved: (game: SavedGame) => void;
}

export function EditGameForm({
  draft,
  edited,
  songs,
  onSaved,
}: EditGameFormProps) {
  const [title, setTitle] = useState(draft?.title ?? '');
  const [category, setCategory] = useState(draft?.category ?? 'Праздники');
  const [duration, setDuration] = useState(
    String(draft?.durationSeconds ?? 30),
  );
  const [questions, setQuestions] = useState<QuestionFields[]>(
    () =>
      draft?.questions.map((question) => ({
        ...blankQuestion(),
        ...question,
        kind: question.kind ?? 'missing-word',
        hint: question.hint ?? '',
        finalHint: question.finalHint ?? '',
        songId: question.songId ?? '',
        alternatives: question.alternatives?.join('\n') ?? '',
        choices:
          question.choices
            ?.filter(
              (choice) =>
                question.kind !== 'odd-line' || choice !== question.answer,
            )
            .join('\n') ?? '',
      })) ?? [blankQuestion()],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const emptyDraft =
    questions.length === 1 &&
    !questions[0].songSection &&
    !questions[0].line &&
    !questions[0].answer &&
    !questions[0].songId &&
    !questions[0].songIds?.some(Boolean) &&
    !questions[0].timeline?.some(({ songId }) => songId) &&
    !questions[0].clips?.some(({ songId }) => songId) &&
    !questions[0].hint &&
    !questions[0].finalHint &&
    !questions[0].imageId &&
    !questions[0].imageFile &&
    !questions[0].alternatives &&
    !questions[0].choices;
  const canAddSongRound =
    emptyDraft || questions.length <= maxGameQuestions - 2;

  function changeQuestion(index: number, change: Partial<QuestionFields>) {
    setQuestions((current) =>
      current.map((question, currentIndex) => {
        if (currentIndex === index) return { ...question, ...change };
        if (
          currentIndex === index + 1 &&
          current[index].songSection === 'verse' &&
          change.songId !== undefined
        ) {
          return { ...question, songId: change.songId };
        }
        return question;
      }),
    );
  }

  function addSongRound(kind: SongRoundKind) {
    if (!canAddSongRound) return;
    const verse: QuestionFields = {
      ...blankQuestion(),
      kind,
      songSection: 'verse',
      audioStartSeconds: kind === 'sing-missing-word' ? 0 : undefined,
    };
    const chorus: QuestionFields = {
      ...blankQuestion(),
      kind,
      songSection: 'chorus',
    };
    setQuestions((current) => [...(emptyDraft ? [] : current), verse, chorus]);
  }

  function removeQuestion(index: number) {
    const section = questions[index].songSection;
    const start = section === 'chorus' ? index - 1 : index;
    const count = section ? 2 : 1;
    setQuestions((current) => {
      const remaining = current.filter(
        (_, position) => position < start || position >= start + count,
      );
      return remaining.length ? remaining : [blankQuestion()];
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const imageIds = await Promise.all(
        questions.map(async ({ kind, imageId, imageFile }) => {
          if (kind !== 'picture-song') return undefined;
          if (!imageFile) return imageId;
          return (await uploadGameImage(imageFile)).id;
        }),
      );
      const saved = await saveGame(
        {
          title,
          category,
          durationSeconds: Number(duration),
          questions: questions.map(
            (
              {
                kind,
                line,
                answer,
                hint,
                finalHint,
                songId,
                songIds,
                hallVoteCounts,
                explanation,
                audioAssetId,
                audioStartSeconds,
                audioEndSeconds,
                audioContinuationEndSeconds,
                releaseYear,
                timeline,
                clips,
                alternatives,
                choices,
                wrongWordIndex,
                songSection,
              },
              index,
            ) => ({
              kind,
              line,
              answer,
              imageId: imageIds[index],
              hint: supportsTimedHint(kind) ? hint : undefined,
              finalHint: kind === 'three-clues' ? finalHint : undefined,
              wrongWordIndex:
                kind === 'word-substitution' ? wrongWordIndex : undefined,
              songId: songId || undefined,
              songIds:
                kind === 'word-search' ||
                kind === 'artist-match' ||
                kind === 'song-common' ||
                kind === 'topic-blitz' ||
                kind === 'hall-answer'
                  ? songIds?.filter(Boolean)
                  : undefined,
              hallVoteCounts:
                kind === 'hall-answer' &&
                hallVoteCounts?.some((count) => count !== null)
                  ? hallVoteCounts
                  : undefined,
              explanation: kind === 'song-common' ? explanation : undefined,
              audioAssetId: usesSongRecording(kind) ? audioAssetId : undefined,
              releaseYear: kind === 'guess-decade' ? releaseYear : undefined,
              timeline: kind === 'song-timeline' ? timeline : undefined,
              clips: usesClipSequence(kind) ? clips : undefined,
              audioStartSeconds:
                kind === 'sing-missing-word' ||
                answersAfterClip(kind) ||
                kind === 'voice-volume' ||
                usesStagedPerformance(kind)
                  ? audioStartSeconds
                  : undefined,
              audioEndSeconds:
                kind === 'sing-missing-word' ||
                answersAfterClip(kind) ||
                kind === 'voice-volume' ||
                usesStagedPerformance(kind)
                  ? audioEndSeconds
                  : undefined,
              audioContinuationEndSeconds:
                kind === 'finish-chorus'
                  ? audioContinuationEndSeconds
                  : undefined,
              choices: usesAnswerChoices(kind)
                ? [
                    ...choices
                      .split('\n')
                      .map((choice) => choice.trim())
                      .filter(Boolean),
                    ...(kind === 'odd-line' ? [answer.trim()] : []),
                  ]
                : undefined,
              songSection,
              alternatives: alternatives
                .split('\n')
                .map((alternative) => alternative.trim())
                .filter(Boolean),
            }),
          ),
        },
        edited,
      );
      onSaved(saved);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <h2>{edited ? 'Редактировать игру' : 'Новая игра'}</h2>
      <fieldset className={styles.fields} disabled={busy}>
        <Field
          id="game-title"
          label="Название игры"
          required
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.currentTarget.value)}
        />
        <Field
          id="game-category"
          label="Категория"
          list="game-categories"
          required
          maxLength={50}
          value={category}
          onChange={(event) => setCategory(event.currentTarget.value)}
        />
        <datalist id="game-categories">
          <option value="Праздники" />
          <option value="Жанры" />
          <option value="Эпохи" />
        </datalist>
        <Field
          id="game-duration"
          label="Секунд на задание"
          type="number"
          required
          min={10}
          max={120}
          value={duration}
          onChange={(event) => setDuration(event.currentTarget.value)}
        />
        {questions.map((question, index) => (
          <QuestionForm
            key={question.id}
            index={index}
            question={question}
            songs={songs}
            canRemove={
              question.songSection !== 'chorus' && questions.length > 1
            }
            onChange={(change) => changeQuestion(index, change)}
            onRemove={() => removeQuestion(index)}
          />
        ))}
        <button
          className={styles.secondary}
          type="button"
          disabled={questions.length >= maxGameQuestions}
          onClick={() =>
            setQuestions((current) => [...current, blankQuestion()])
          }
        >
          Добавить задание
        </button>
        <p>
          В командной игре добавьте каждой команде свой куплет и припев из одной
          песни.
        </p>
        <button
          className={styles.secondary}
          type="button"
          disabled={!canAddSongRound}
          onClick={() => addSongRound('sing-missing-word')}
        >
          Пропуски: добавить куплет и припев
        </button>
        <button
          className={styles.secondary}
          type="button"
          disabled={!canAddSongRound}
          onClick={() => addSongRound('word-substitution')}
        >
          Замена слов: добавить куплет и припев
        </button>
        <Button type="submit">{busy ? 'Сохраняем…' : 'Сохранить игру'}</Button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
