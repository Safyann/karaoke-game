import { useState } from 'react';
import type { Ref, SubmitEvent } from 'react';
import { maxGameQuestions } from '../../../../shared/game/game-limits';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesSongRecording,
  usesStagedPerformance,
  usesClipSequence,
} from '../../../../shared/game/question-kind';
import { songSectionLabels } from '../../../../shared/game/song-section';
import { isKaraokeQuestion } from '../../../../shared/game/karaoke-gaps';
import type { KaraokeQuestionKind } from '../../../../shared/game/karaoke-gaps';
import { saveGame, uploadGameImage } from '../../../entities/game';
import type { SavedGame } from '../../../entities/game';
import type { Song } from '../../../entities/song';
import { Button, Field } from '../../../shared/ui';
import { questionKindLabel } from './QuestionKindSelect';
import styles from './EditGameForm.module.css';
import { blankQuestion } from '../model/gameFormFields';
import { QuestionForm } from './QuestionForm';
import type { QuestionFields, GameFormFields } from '../model/gameFormFields';

interface EditGameFormProps {
  fields: GameFormFields;
  edited?: SavedGame;
  songs: Song[];
  busy: boolean;
  status: string;
  titleRef: Ref<HTMLInputElement>;
  onChange: (update: (fields: GameFormFields) => GameFormFields) => void;
  onSaving: (busy: boolean) => void;
  onSaved: (game: SavedGame) => void;
}

export function EditGameForm({
  fields: { title, category, duration, questions },
  edited,
  songs,
  busy,
  status,
  titleRef,
  onChange,
  onSaving,
  onSaved,
}: EditGameFormProps) {
  const [error, setError] = useState('');
  const [activeId, setActiveId] = useState(() =>
    questions.length === 1 && !questions[0].kind ? questions[0].id : undefined,
  );
  const [listStatus, setListStatus] = useState('');
  const songTitles = new Map(songs.map(({ id, title }) => [id, title]));
  const emptyDraft = questions.length === 1 && !questions[0].kind;
  const canAddSongRound = emptyDraft || questions.length < maxGameQuestions;
  const entries = questions.flatMap((question, index) => {
    if (
      question.songSection === 'chorus' &&
      questions[index - 1]?.songSection === 'verse'
    ) {
      return [];
    }
    const paired =
      question.songSection === 'verse' &&
      questions[index + 1]?.songSection === 'chorus';
    const members = questions.slice(index, index + (paired ? 2 : 1));
    return [{ question, index, members }];
  });

  function setQuestions(
    update: (questions: QuestionFields[]) => QuestionFields[],
  ) {
    onChange((current) => ({
      ...current,
      questions: update(current.questions),
    }));
  }

  function changeQuestion(index: number, change: Partial<QuestionFields>) {
    setQuestions((current) =>
      current.map((question, currentIndex) => {
        if (currentIndex === index) {
          return { ...question, ...change };
        }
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

  function addSongRound(kind: KaraokeQuestionKind) {
    if (!canAddSongRound) {
      return;
    }
    insertQuestions(
      [{ ...blankQuestion(), kind, audioStartSeconds: 0 }],
      emptyDraft,
    );
  }

  function replaceWordRound({
    question,
    index,
    members,
  }: (typeof entries)[number]) {
    let first = index;
    let last = index + members.length;
    if (!question.songSection) {
      const sameRound = (other: QuestionFields | undefined) =>
        other &&
        other.kind === question.kind &&
        other.songId === question.songId &&
        !other.songSection;
      while (sameRound(questions[first - 1])) {
        first -= 1;
      }
      while (sameRound(questions[last])) {
        last += 1;
      }
    }

    const source = questions.slice(first, last);
    const replacement: QuestionFields = {
      ...blankQuestion(),
      kind:
        question.kind === 'word-substitution'
          ? 'karaoke-substitution'
          : 'karaoke-gaps',
      songId: question.songId,
      audioStartSeconds: source[0].audioStartSeconds ?? 0,
      audioEndSeconds: source.at(-1)?.audioEndSeconds,
      karaokeSource: source
        .map(({ line, answer }) => `${line} · ${answer}`)
        .join('\n'),
    };
    setQuestions((current) => [
      ...current.slice(0, first),
      replacement,
      ...current.slice(last),
    ]);
    openQuestion(replacement.id);
  }

  function addQuestion() {
    if (questions.length >= maxGameQuestions) {
      return;
    }
    insertQuestions([blankQuestion()]);
  }

  function insertQuestions(added: QuestionFields[], replaceBlank = false) {
    setQuestions((current) => {
      const base = replaceBlank ? [] : current;
      const index =
        base.at(-1)?.kind === 'final-wager' ? base.length - 1 : base.length;
      return [...base.slice(0, index), ...added, ...base.slice(index)];
    });
    openQuestion(added[0].id);
  }

  function focusItem(id: string) {
    requestAnimationFrame(() =>
      document.getElementById(`question-row-${id}`)?.focus(),
    );
  }

  function openQuestion(id: string) {
    setActiveId(id);
    requestAnimationFrame(() => {
      const format = document.getElementById(`question-kind-${id}`);
      const entry = entries.find(({ members }) =>
        members.some((member) => member.id === id),
      );
      (
        format ??
        document.getElementById(`question-row-${entry?.question.id ?? id}`)
      )?.focus();
    });
  }

  function moveEntry(position: number, direction: -1 | 1) {
    const entry = entries[position];
    const neighbor = entries[position + direction];
    if (
      !neighbor ||
      (direction < 0 ? entry : neighbor).question.kind === 'final-wager'
    ) {
      return;
    }
    const [first, second] =
      direction < 0 ? [neighbor, entry] : [entry, neighbor];
    setQuestions((current) => [
      ...current.slice(0, first.index),
      ...second.members,
      ...first.members,
      ...current.slice(second.index + second.members.length),
    ]);
    setListStatus(`Перемещено на позицию ${position + direction + 1}.`);
    focusItem(entry.question.id);
  }

  function duplicateEntry({
    question,
    index,
    members,
  }: (typeof entries)[number]) {
    if (
      question.kind === 'final-wager' ||
      questions.length + members.length > maxGameQuestions
    ) {
      return;
    }
    const copies = members.map((member) => ({
      ...member,
      id: crypto.randomUUID(),
    }));
    const after = index + members.length;
    setQuestions((current) => [
      ...current.slice(0, after),
      ...copies,
      ...current.slice(after),
    ]);
    setListStatus('Копия добавлена после исходного задания.');
    openQuestion(copies[0].id);
  }

  function removeEntry(position: number) {
    const { index, members } = entries[position];
    const remaining = [
      ...questions.slice(0, index),
      ...questions.slice(index + members.length),
    ];
    if (!remaining.length) {
      remaining.push(blankQuestion());
    }
    setQuestions(() => remaining);
    if (members.some(({ id }) => id === activeId)) {
      setActiveId(undefined);
    }
    setListStatus('Задание убрано.');
    const next = entries[position + 1] ?? entries[position - 1];
    focusItem(next?.question.id ?? remaining[0].id);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const missingFormat = questions.findIndex(({ kind }) => !kind);
    if (missingFormat !== -1) {
      setError(`Выберите тип задания ${missingFormat + 1}.`);
      openQuestion(questions[missingFormat].id);
      return;
    }
    onSaving(true);
    setError('');
    try {
      const imageIds = await Promise.all(
        questions.map(async ({ kind, imageId, imageFile }) => {
          if (kind !== 'picture-song') {
            return undefined;
          }
          if (!imageFile) {
            return imageId;
          }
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
                isKaraokeQuestion(kind) ||
                answersAfterClip(kind) ||
                kind === 'voice-volume' ||
                usesStagedPerformance(kind)
                  ? audioStartSeconds
                  : undefined,
              audioEndSeconds:
                kind === 'sing-missing-word' ||
                isKaraokeQuestion(kind) ||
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
      const message = (failure as Error).message;
      setError(message);
      const number = message.match(/задани(?:е|и|я)\s+(\d+)/iu)?.[1];
      const invalid = number && questions[Number(number) - 1];
      if (invalid) {
        openQuestion(invalid.id);
      }
    } finally {
      onSaving(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <h2>{edited ? 'Редактировать игру' : 'Новая игра'}</h2>
      <fieldset className={styles.fields} disabled={busy}>
        <Field
          id="game-title"
          ref={titleRef}
          label="Название игры"
          required
          maxLength={120}
          value={title}
          onChange={({ currentTarget: { value } }) =>
            onChange((current) => ({ ...current, title: value }))
          }
        />
        <Field
          id="game-category"
          label="Категория"
          list="game-categories"
          required
          maxLength={50}
          value={category}
          onChange={({ currentTarget: { value } }) =>
            onChange((current) => ({ ...current, category: value }))
          }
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
          onChange={({ currentTarget: { value } }) =>
            onChange((current) => ({ ...current, duration: value }))
          }
        />
        <h3 className={styles.questionsTitle}>Задания</h3>
        <p className={styles.listStatus} role="status">
          {listStatus}
        </p>
        <ol className={styles.questionList}>
          {entries.map((entry, position) => {
            const { question, index, members } = entry;
            const canReplaceWithKaraoke =
              question.kind === 'missing-word' ||
              question.kind === 'sing-missing-word' ||
              question.kind === 'word-substitution';
            const activeOffset = members.findIndex(({ id }) => id === activeId);
            const active = members[activeOffset];
            const panelId = `question-panel-${question.id}`;
            const order =
              members.length === 1
                ? `${index + 1}`
                : `${index + 1}–${index + members.length}`;
            const format =
              members.length === 1
                ? questionKindLabel(question.kind)
                : question.kind === 'sing-missing-word'
                  ? 'Пропуски · куплет и припев'
                  : 'Слово-подмена · куплет и припев';
            const songId =
              question.songId ||
              question.clips?.[0]?.songId ||
              question.songIds?.find(Boolean) ||
              question.timeline?.[0]?.songId;
            const summary =
              (songId && songTitles.get(songId)) ||
              question.answer ||
              question.line;
            return (
              <li key={question.id} className={styles.questionItem}>
                <div className={styles.questionRow}>
                  <button
                    className={styles.questionToggle}
                    type="button"
                    id={`question-row-${question.id}`}
                    aria-expanded={Boolean(active)}
                    aria-controls={panelId}
                    onClick={() =>
                      setActiveId(active ? undefined : question.id)
                    }
                  >
                    <span className={styles.questionNumber}>{order}</span>
                    <span className={styles.questionLabel}>
                      <strong>{format}</strong>
                      {summary && (
                        <span className={styles.questionSummary}>
                          {summary}
                        </span>
                      )}
                    </span>
                    <span className={styles.questionChevron} aria-hidden="true">
                      ⌄
                    </span>
                  </button>
                  <div className={styles.questionActions}>
                    <button
                      type="button"
                      aria-label={`Поднять задание ${order}`}
                      title="Поднять"
                      disabled={
                        position === 0 || question.kind === 'final-wager'
                      }
                      onClick={() => moveEntry(position, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      aria-label={`Опустить задание ${order}`}
                      title="Опустить"
                      disabled={
                        position === entries.length - 1 ||
                        entries[position + 1].question.kind === 'final-wager'
                      }
                      onClick={() => moveEntry(position, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      aria-label={`Дублировать задание ${order}`}
                      disabled={
                        question.kind === 'final-wager' ||
                        questions.length + members.length > maxGameQuestions
                      }
                      onClick={() => duplicateEntry(entry)}
                    >
                      Дублировать
                    </button>
                    <button
                      type="button"
                      aria-label={`Убрать задание ${order}`}
                      disabled={questions.length === 1}
                      onClick={() => removeEntry(position)}
                    >
                      Убрать
                    </button>
                  </div>
                </div>
                <div
                  id={panelId}
                  className={styles.questionPanel}
                  hidden={!active}
                >
                  {active && (
                    <>
                      {canReplaceWithKaraoke && (
                        <button
                          className={styles.secondary}
                          type="button"
                          onClick={() => replaceWordRound(entry)}
                        >
                          Заменить раунд караоке
                        </button>
                      )}
                      {members.length > 1 && (
                        <div
                          className={styles.questionActions}
                          role="group"
                          aria-label="Часть песни"
                        >
                          {members.map((member) => (
                            <button
                              type="button"
                              key={member.id}
                              aria-pressed={member.id === active.id}
                              onClick={() => setActiveId(member.id)}
                            >
                              {member.songSection &&
                                songSectionLabels[member.songSection]}
                            </button>
                          ))}
                        </div>
                      )}
                      <QuestionForm
                        key={active.id}
                        index={index + activeOffset}
                        question={active}
                        songs={songs}
                        onChange={(change) =>
                          changeQuestion(index + activeOffset, change)
                        }
                      />
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        <button
          className={styles.secondary}
          type="button"
          disabled={questions.length >= maxGameQuestions}
          onClick={addQuestion}
        >
          Добавить задание
        </button>
        <button
          className={styles.secondary}
          type="button"
          disabled={!canAddSongRound}
          onClick={() => addSongRound('karaoke-gaps')}
        >
          Добавить раунд «Пропуски»
        </button>
        <button
          className={styles.secondary}
          type="button"
          disabled={!canAddSongRound}
          onClick={() => addSongRound('karaoke-substitution')}
        >
          Добавить раунд «Замена слов»
        </button>
      </fieldset>
      <div className={styles.saveBar}>
        {error && <p role="alert">{error}</p>}
        <p role="status">{status}</p>
        <Button type="submit" disabled={busy}>
          {busy ? 'Сохраняем…' : 'Сохранить игру'}
        </Button>
      </div>
    </form>
  );
}
