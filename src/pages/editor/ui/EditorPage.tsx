import { useEffect, useState } from 'react';
import { splitWordParts } from '../../../../shared/game/word-parts';
import { loadGameCatalog } from '../../../entities/game';
import type { GameDraft, GamePreset, SavedGame } from '../../../entities/game';
import { loadSongs } from '../../../entities/song';
import type { Song } from '../../../entities/song';
import { EditGameForm } from '../../../features/edit-game';
import { Button } from '../../../shared/ui';
import styles from './EditorPage.module.css';

interface Selection {
  key: string;
  draft?: GameDraft;
  edited?: SavedGame;
}

export function EditorPage() {
  const [games, setGames] = useState<SavedGame[]>([]);
  const [presets, setPresets] = useState<GamePreset[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [selection, setSelection] = useState<Selection>({ key: 'new' });
  const [message, setMessage] = useState('');
  const [catalogError, setCatalogError] = useState('');
  const [songError, setSongError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadGameCatalog(controller.signal).then(
      ({ custom, presets }) => {
        if (controller.signal.aborted) return;
        setGames((current) => [
          ...current,
          ...custom.filter(({ id }) => !current.some((game) => game.id === id)),
        ]);
        setPresets(presets);
      },
      (failure: Error) => {
        if (!controller.signal.aborted) setCatalogError(failure.message);
      },
    );
    void loadSongs(controller.signal).then(setSongs, (failure: Error) => {
      if (!controller.signal.aborted) setSongError(failure.message);
    });
    return () => controller.abort();
  }, []);

  function saved(game: SavedGame) {
    setGames((current) => [
      game,
      ...current.filter(({ id }) => id !== game.id),
    ]);
    setSelection((current) =>
      current.key === selection.key
        ? { key: `${game.id}:${game.revision}`, draft: game, edited: game }
        : current,
    );
    setMessage(`«${game.title}» сохранена и доступна в комнате.`);
  }

  function prepareSingingRound(game: SavedGame) {
    setMessage('');
    setSelection({
      key: crypto.randomUUID(),
      draft: {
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
      },
    });
  }

  return (
    <div className={styles.layout}>
      <h1>Редактор игр</h1>
      <section className={styles.catalog} aria-labelledby="games-title">
        <h2 id="games-title">Игры</h2>
        <Button
          onClick={() => {
            setMessage('');
            setSelection({ key: crypto.randomUUID() });
          }}
        >
          Создать игру
        </Button>
        {games.map((game) => (
          <div key={game.id} className={styles.item}>
            <span>{game.title}</span>
            <button
              type="button"
              aria-label={`Редактировать «${game.title}»`}
              onClick={() => {
                setMessage('');
                setSelection({
                  key: `${game.id}:${game.revision}`,
                  draft: game,
                  edited: game,
                });
              }}
            >
              Редактировать
            </button>
            {game.questions.every(
              ({ kind, songSection, wrongWordIndex }) =>
                kind === 'word-substitution' &&
                songSection &&
                wrongWordIndex !== undefined,
            ) && (
              <button type="button" onClick={() => prepareSingingRound(game)}>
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
              onClick={() => {
                setMessage('');
                setSelection({
                  key: crypto.randomUUID(),
                  draft: { ...preset, title: `${preset.title} — копия` },
                });
              }}
            >
              Копировать
            </button>
          </div>
        ))}
        {catalogError && <p role="status">{catalogError}</p>}
        {songError && <p role="status">Фонотека недоступна. {songError}</p>}
        {message && <p role="status">{message}</p>}
      </section>
      <EditGameForm
        key={selection.key}
        draft={selection.draft}
        edited={selection.edited}
        songs={songs}
        onSaved={saved}
      />
    </div>
  );
}
