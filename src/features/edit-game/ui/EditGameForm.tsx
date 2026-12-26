import { useState } from 'react';
import type { FormEvent } from 'react';
import { maxGameQuestions } from '../../../../shared/game/game-limits';
import { saveGame } from '../../../entities/game';
import type {
  GameDraft,
  QuestionKind,
  SavedGame,
} from '../../../entities/game';
import type { Song } from '../../../entities/song';
import { Button, Field, WordLine } from '../../../shared/ui';
import styles from './EditGameForm.module.css';

interface QuestionFields {
  id: string;
  kind: QuestionKind;
  line: string;
  answer: string;
  alternatives: string;
  songId: string;
  audioAssetId?: string;
  hint: string;
  wrongWordIndex?: number;
}

function blankQuestion(): QuestionFields {
  return {
    id: crypto.randomUUID(),
    kind: 'sing-missing-word',
    line: '',
    answer: '',
    alternatives: '',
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
  const isBacking = question.kind === 'backing-track' || isSinging;
  const isIntro = question.kind === 'intro-song';
  const isAudio = isBacking || isIntro;
  const isSubstitution = question.kind === 'word-substitution';
  const backingSongs = songs.filter(({ assets }) =>
    assets.some(({ kind }) => kind === 'backing'),
  );
  const introSongs = songs.filter((entry) => introFiles(entry).length > 0);
  const availableSongs = isBacking
    ? backingSongs
    : isIntro
      ? introSongs
      : songs;

  function changeKind(kind: string) {
    if (
      kind === 'backing-track' ||
      kind === 'intro-song' ||
      kind === 'sing-missing-word'
    ) {
      const candidates = kind === 'intro-song' ? introSongs : backingSongs;
      const selected = candidates.find(({ id }) => id === question.songId);
      let answer = question.answer;
      if (kind === 'sing-missing-word') {
        if (isAudio && !isSinging && answer === song?.title) answer = '';
      } else if (!answer || isSinging) {
        answer = selected?.title ?? '';
      }
      onChange({
        kind,
        songId: selected?.id ?? '',
        audioAssetId:
          kind === 'intro-song' ? introFiles(selected)[0]?.id : undefined,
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
      audioAssetId: isIntro ? introFiles(selected)[0]?.id : undefined,
      answer:
        isAudio &&
        !isSinging &&
        (!question.answer || question.answer === song?.title)
          ? (selected?.title ?? '')
          : question.answer,
    });
  }

  return (
    <fieldset className={styles.question}>
      <legend>Задание {index + 1}</legend>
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
          <option value="word-substitution">Слово-подмена</option>
        </select>
      </label>
      <label className={styles.field}>
        {isBacking
          ? 'Песня с минусовкой'
          : isIntro
            ? 'Песня с треком или отрывком'
            : 'Песня из фонотеки'}
        <select
          required={isAudio}
          value={question.songId}
          onChange={(event) => changeSong(event.currentTarget.value)}
        >
          <option value="">{isAudio ? 'Выберите песню' : 'Без песни'}</option>
          {availableSongs.map(({ id, title, artist }) => (
            <option key={id} value={id}>
              {title}
              {artist ? ` · ${artist}` : ''}
            </option>
          ))}
        </select>
      </label>
      {isBacking && backingSongs.length === 0 && (
        <p>Сначала добавьте песню с минусовкой в фонотеку.</p>
      )}
      {isIntro && introSongs.length === 0 && (
        <p>Сначала добавьте трек или отрывок в фонотеку.</p>
      )}
      {isIntro && song && (
        <label className={styles.field}>
          Запись для вступления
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
      {(!isAudio || isSinging) && song?.lyrics && (
        <details>
          <summary>Посмотреть текст песни</summary>
          <p className={styles.lyrics}>{song.lyrics}</p>
        </details>
      )}
      {(!isAudio || isSinging) && (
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
          <p>Отметьте подменённое слово в строке.</p>
          <WordLine
            line={question.line}
            selected={question.wrongWordIndex}
            onSelect={(wrongWordIndex) => onChange({ wrongWordIndex })}
          />
        </>
      )}
      <Field
        id={`answer-${question.id}`}
        maxLength={80}
        required
        label={
          isEmoji || (isAudio && !isSinging)
            ? 'Название песни'
            : isSubstitution || isSinging
              ? 'Правильное слово'
              : 'Правильный ответ'
        }
        value={question.answer}
        onChange={(event) => onChange({ answer: event.currentTarget.value })}
      />
      {isEmoji && (
        <Field
          id={`hint-${question.id}`}
          maxLength={160}
          label="Подсказка на середине таймера"
          value={question.hint}
          onChange={(event) => onChange({ hint: event.currentTarget.value })}
        />
      )}
      <label className={styles.field}>
        Допустимые варианты, каждый с новой строки
        <textarea
          rows={2}
          maxLength={650}
          value={question.alternatives}
          onChange={(event) =>
            onChange({ alternatives: event.currentTarget.value })
          }
        />
      </label>
      {canRemove && (
        <button className={styles.secondary} type="button" onClick={onRemove}>
          Убрать задание {index + 1}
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
      })) ?? [blankQuestion()],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function changeQuestion(id: string, change: Partial<QuestionFields>) {
    setQuestions((current) =>
      current.map((question) =>
        question.id === id ? { ...question, ...change } : question,
      ),
    );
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
              alternatives,
              wrongWordIndex,
            }) => ({
              kind,
              line,
              answer,
              hint: kind === 'emoji-song' ? hint : undefined,
              wrongWordIndex:
                kind === 'word-substitution' ? wrongWordIndex : undefined,
              songId: songId || undefined,
              audioAssetId: kind === 'intro-song' ? audioAssetId : undefined,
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
            canRemove={questions.length > 1}
            onChange={(change) => changeQuestion(question.id, change)}
            onRemove={() =>
              setQuestions((current) =>
                current.filter(({ id }) => id !== question.id),
              )
            }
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
        <Button type="submit">{busy ? 'Сохраняем…' : 'Сохранить игру'}</Button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
