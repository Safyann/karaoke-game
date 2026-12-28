import { useEffect, useRef, useState } from 'react';
import { splitWordParts } from '../../../../shared/game/word-parts';
import { loadGameCatalog } from '../../../entities/game';
import type { GameDraft, GamePreset, SavedGame } from '../../../entities/game';
import { loadSongs } from '../../../entities/song';
import type { Song } from '../../../entities/song';
import {
  createGameFormFields,
  EditGameForm,
} from '../../../features/edit-game';
import type { GameFormFields } from '../../../features/edit-game';
import { Button } from '../../../shared/ui';
import styles from './EditorPage.module.css';

interface Selection {
  key: string;
  fields: GameFormFields;
  edited?: SavedGame;
  focusTitle?: boolean;
}

export function EditorPage() {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [presets, setPresets] = useState<GamePreset[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [selection, setSelection] = useState<Selection>(() => ({
    key: 'new',
    fields: createGameFormFields(),
  }));
  const [drafts, setDrafts] = useState<Record<string, GameFormFields>>({});
  const [catalogOpen, setCatalogOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [songError, setSongError] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selection.focusTitle) {
      titleRef.current?.focus();
    }
  }, [selection]);

  useEffect(() => {
    const controller = new AbortController();
    void loadGameCatalog(controller.signal).then(
      ({ custom, presets }) => {
        if (controller.signal.aborted) {
          return;
        }
        setGames((current) => [
          ...current,
          ...custom.filter(({ id }) => !current.some((game) => game.id === id)),
        ]);
        setPresets(presets);
      },
      (failure: Error) => {
        if (!controller.signal.aborted) {
          setCatalogError(failure.message);
        }
      },
    );
    void loadSongs(controller.signal).then(setSongs, (failure: Error) => {
      if (!controller.signal.aborted) {
        setSongError(failure.message);
      }
    });
    return () => controller.abort();
  }, []);

  function openForm(key: string, draft?: GameDraft, edited?: SavedGame) {
    setMessage('');
    setCatalogOpen(false);
    setSelection({
      key,
      fields: createGameFormFields(draft),
      edited,
      focusTitle: true,
    });
  }

  function changeDraft(update: (fields: GameFormFields) => GameFormFields) {
    setMessage('');
    setDrafts((current) => ({
      ...current,
      [selection.key]: update(current[selection.key] ?? selection.fields),
    }));
  }

  function saved(game: SavedGame) {
    setGames((current) => [
      game,
      ...current.filter(({ id }) => id !== game.id),
    ]);
    setDrafts((current) => {
      const remaining = { ...current };
      delete remaining[selection.key];
      return remaining;
    });
    setSelection({
      key: `${game.id}:${game.revision}`,
      fields: createGameFormFields(game),
      edited: game,
    });
    setMessage(`«${game.title}» сохранена и доступна в комнате.`);
  }

  function prepareSingingRound(game: SavedGame) {
    openForm(`singing:${game.id}:${game.revision}`, {
      title: `Пропуски — ${game.title}`.slice(0, 120),
      category: game.category,
      durationSeconds: game.durationSeconds,
      questions: game.questions.map((question) => ({
        kind: 'sing-missing-word',
        songId: question.songId,
        songSection: question.songSection,
        line: splitWordParts(question.line)
          .map(({ text, wordIndex }) =>
            wordIndex === question.wrongWordIndex ? '___' : text,
          )
          .join(''),
        answer: question.answer,
        alternatives: question.alternatives,
      })),
    });
  }

  return (
    <div className={styles.layout}>
      <h1>Редактор игр</h1>
      <button
        className={styles.catalogToggle}
        type="button"
        aria-expanded={catalogOpen}
        aria-controls="game-catalog"
        onClick={() => setCatalogOpen((open) => !open)}
      >
        {catalogOpen ? 'Свернуть список игр' : 'Показать список игр'}
      </button>
      <section
        id="game-catalog"
        className={
          catalogOpen ? styles.catalog : `${styles.catalog} ${styles.collapsed}`
        }
        aria-labelledby="games-title"
      >
        <h2 id="games-title">Игры</h2>
        <Button disabled={saving} onClick={() => openForm('new')}>
          Создать игру
        </Button>
        {games.map((game) => (
          <div key={game.id} className={styles.item}>
            <span>{game.title}</span>
            <button
              type="button"
              aria-label={`Редактировать «${game.title}»`}
              disabled={saving}
              onClick={() =>
                openForm(`${game.id}:${game.revision}`, game, game)
              }
            >
              Редактировать
            </button>
            {game.questions.every(
              ({ kind, songSection, wrongWordIndex }) =>
                kind === 'word-substitution' &&
                songSection &&
                wrongWordIndex !== undefined,
            ) && (
              <button
                type="button"
                disabled={saving}
                onClick={() => prepareSingingRound(game)}
              >
                Скопировать как пропуски
              </button>
            )}
          </div>
        ))}
        {presets.length > 0 && <h3>Готовые наборы</h3>}
        {presets.map((preset) => (
          <div key={preset.id} className={styles.item}>
            <span>{preset.title}</span>
            <button
              type="button"
              aria-label={`Копировать «${preset.title}»`}
              disabled={saving}
              onClick={() =>
                openForm(`preset:${preset.id}`, {
                  ...preset,
                  title: `${preset.title} — копия`,
                })
              }
            >
              Копировать
            </button>
          </div>
        ))}
        {catalogError && <p role="status">{catalogError}</p>}
        {songError && <p role="status">Фонотека недоступна. {songError}</p>}
      </section>
      <EditGameForm
        key={selection.key}
        fields={drafts[selection.key] ?? selection.fields}
        edited={selection.edited}
        songs={songs}
        busy={saving}
        status={
          message ||
          (drafts[selection.key] ? 'Черновик сохранён в этой вкладке.' : '')
        }
        titleRef={titleRef}
        onChange={changeDraft}
        onSaving={setSaving}
        onSaved={saved}
      />
    </div>
  );
}
