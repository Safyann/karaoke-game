import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  maxAudioStartSeconds,
  maxGameQuestions,
  maxSongSectionLength,
} from '../../../../shared/game/game-limits';
import { songSectionLabels } from '../../../../shared/game/song-section';
import type { SongSection } from '../../../../shared/game/song-section';
import { saveGame } from '../../../entities/game';
import type {
  GameDraft,
  QuestionKind,
  SavedGame,
} from '../../../entities/game';
import type { Song } from '../../../entities/song';
import { audioUrl } from '../../../entities/song';
import { Button, Field, WordLine } from '../../../shared/ui';
import styles from './EditGameForm.module.css';

interface QuestionFields {
  id: string;
  kind: QuestionKind;
  line: string;
  answer: string;
  alternatives: string;
  choices: string;
  songId: string;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  hint: string;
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
  };
}

function introFiles(song?: Song) {
  return (
    song?.assets.filter(({ kind }) => kind === 'track' || kind === 'excerpt') ??
    []
  );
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
  const isSinging = question.kind === 'sing-missing-word';
  const isVolume = question.kind === 'voice-volume';
  const isBacking = question.kind === 'backing-track' || isSinging || isVolume;
  const isChorus = question.kind === 'finish-chorus';
  const usesRecording = question.kind === 'intro-song' || isChorus;
  const isAudio = isBacking || usesRecording;
  const isSubstitution = question.kind === 'word-substitution';
  const section = question.songSection;
  const backingAudio = useRef<HTMLAudioElement>(null);
  const previewAsset = isChorus
    ? introFiles(song).find(({ id }) => id === question.audioAssetId)
    : song?.assets.find(({ kind }) => kind === 'backing');
  const backingSongs = songs.filter(({ assets }) =>
    assets.some(({ kind }) => kind === 'backing'),
  );
  const introSongs = songs.filter((entry) => introFiles(entry).length > 0);
  const availableSongs = isBacking
    ? backingSongs
    : usesRecording
      ? introSongs
      : songs;

  function changeKind(kind: string) {
    if (
      kind === 'backing-track' ||
      kind === 'intro-song' ||
      kind === 'finish-chorus' ||
      kind === 'voice-volume' ||
      kind === 'sing-missing-word'
    ) {
      const needsRecording = kind === 'intro-song' || kind === 'finish-chorus';
      const candidates = needsRecording ? introSongs : backingSongs;
      const selected = candidates.find(({ id }) => id === question.songId);
      let answer = question.answer;
      if (
        kind === 'sing-missing-word' ||
        kind === 'finish-chorus' ||
        kind === 'voice-volume'
      ) {
        if (isAudio && !isSinging && !isChorus && answer === song?.title)
          answer = '';
      } else if (!answer || isSinging || isChorus || isVolume) {
        answer = selected?.title ?? '';
      }
      onChange({
        kind,
        songId: selected?.id ?? '',
        audioAssetId: needsRecording ? introFiles(selected)[0]?.id : undefined,
        answer,
      });
    } else if (
      kind === 'emoji-song' ||
      kind === 'missing-word' ||
      kind === 'word-substitution'
    ) {
      onChange({ kind });
    }
  }

  function changeSong(songId: string) {
    const selected = availableSongs.find(({ id }) => id === songId);
    onChange({
      songId,
      audioAssetId: usesRecording ? introFiles(selected)[0]?.id : undefined,
      answer:
        isAudio &&
        !isSinging &&
        !isChorus &&
        !isVolume &&
        (!question.answer || question.answer === song?.title)
          ? (selected?.title ?? '')
          : question.answer,
    });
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
            <option value="backing-track">Угадай песню по минусовке</option>
            <option value="intro-song">Угадай по вступлению</option>
            <option value="finish-chorus">Допой припев</option>
            <option value="voice-volume">Голосовой регулятор</option>
            <option value="word-substitution">Слово-подмена</option>
          </select>
        </label>
      )}
      {section !== 'chorus' && (
        <label className={styles.field}>
          {isBacking
            ? 'Песня с минусовкой'
            : usesRecording
              ? 'Песня с треком или отрывком'
              : 'Песня из фонотеки'}
          <select
            required={isAudio || Boolean(section)}
            value={question.songId}
            onChange={(event) => changeSong(event.currentTarget.value)}
          >
            <option value="">
              {isAudio || section ? 'Выберите песню' : 'Без песни'}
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
      {isBacking && backingSongs.length === 0 && (
        <p>Сначала добавьте песню с минусовкой в фонотеку.</p>
      )}
      {usesRecording && introSongs.length === 0 && (
        <p>Сначала добавьте трек или отрывок в фонотеку.</p>
      )}
      {usesRecording && song && (
        <label className={styles.field}>
          {isChorus ? 'Запись с вокалом' : 'Запись для вступления'}
          <select
            required
            value={question.audioAssetId ?? ''}
            onChange={(event) =>
              onChange({ audioAssetId: event.currentTarget.value })
            }
          >
            <option value="">Выберите запись</option>
            {introFiles(song).map(({ id, name }) => (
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
      {((section && isSinging) || isChorus || isVolume) && (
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
              isChorus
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
            label={
              isChorus
                ? 'Пауза перед ответом, секунды'
                : 'Конец в минусовке, секунды'
            }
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
      {!section && (!isAudio || isSinging) && (
        <Field
          id={`line-${question.id}`}
          maxLength={isEmoji ? 200 : 300}
          required
          label={
            isEmoji
              ? 'Ребус из эмодзи'
              : isSubstitution
                ? 'Строка с подменённым словом'
                : 'Строка с пропуском ___'
          }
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
      {!isVolume && (
        <Field
          id={`answer-${question.id}`}
          maxLength={80}
          required
          label={
            isChorus
              ? 'Правильная следующая строка'
              : isEmoji || (isAudio && !isSinging)
                ? 'Название песни'
                : isSubstitution || isSinging
                  ? 'Правильное слово'
                  : 'Правильный ответ'
          }
          value={question.answer}
          onChange={(event) => onChange({ answer: event.currentTarget.value })}
        />
      )}
      {isEmoji && (
        <Field
          id={`hint-${question.id}`}
          maxLength={160}
          label="Подсказка на середине таймера"
          value={question.hint}
          onChange={(event) => onChange({ hint: event.currentTarget.value })}
        />
      )}
      {!isVolume && (
        <label className={styles.field}>
          {isChorus
            ? 'Три варианта, включая правильную строку'
            : 'Допустимые варианты, каждый с новой строки'}
          <textarea
            rows={isChorus ? 3 : 2}
            maxLength={650}
            required={isChorus}
            value={isChorus ? question.choices : question.alternatives}
            onChange={(event) =>
              onChange(
                isChorus
                  ? { choices: event.currentTarget.value }
                  : { alternatives: event.currentTarget.value },
              )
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
        songId: question.songId ?? '',
        alternatives: question.alternatives?.join('\n') ?? '',
        choices: question.choices?.join('\n') ?? '',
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
    !questions[0].hint &&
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
      const saved = await saveGame(
        {
          title,
          category,
          durationSeconds: Number(duration),
          questions: questions.map(
            ({
              kind,
              line,
              answer,
              hint,
              songId,
              audioAssetId,
              audioStartSeconds,
              audioEndSeconds,
              audioContinuationEndSeconds,
              alternatives,
              choices,
              wrongWordIndex,
              songSection,
            }) => ({
              kind,
              line,
              answer,
              hint: kind === 'emoji-song' ? hint : undefined,
              wrongWordIndex:
                kind === 'word-substitution' ? wrongWordIndex : undefined,
              songId: songId || undefined,
              audioAssetId:
                kind === 'intro-song' || kind === 'finish-chorus'
                  ? audioAssetId
                  : undefined,
              audioStartSeconds:
                kind === 'sing-missing-word' ||
                kind === 'finish-chorus' ||
                kind === 'voice-volume'
                  ? audioStartSeconds
                  : undefined,
              audioEndSeconds:
                kind === 'sing-missing-word' ||
                kind === 'finish-chorus' ||
                kind === 'voice-volume'
                  ? audioEndSeconds
                  : undefined,
              audioContinuationEndSeconds:
                kind === 'finish-chorus'
                  ? audioContinuationEndSeconds
                  : undefined,
              choices:
                kind === 'finish-chorus'
                  ? choices
                      .split('\n')
                      .map((choice) => choice.trim())
                      .filter(Boolean)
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
