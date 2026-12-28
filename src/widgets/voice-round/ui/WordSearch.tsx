import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  areWordSearchNeighbors,
  maxWordSearchLength,
  wordSearchSize,
} from '../../../../shared/game/word-search';
import type { WordSearchProgress } from '../../../../shared/game/word-search';
import { Button } from '../../../shared/ui';
import styles from './WordSearch.module.css';

export function WordSearchBoard({ search }: { search: WordSearchProgress }) {
  const found = new Set(search.found.flatMap(({ cells }) => cells));
  return (
    <div className={styles.grid} role="group" aria-label="Сетка букв">
      {search.cells.map((letter, index) => (
        <span key={index} className={styles.cell} data-found={found.has(index)}>
          {letter}
        </span>
      ))}
    </div>
  );
}

interface WordSearchAnswerProps {
  search: WordSearchProgress;
  busy: boolean;
  onAnswer: (answer: string) => void;
}

export function WordSearchAnswer({
  search,
  busy,
  onAnswer,
}: WordSearchAnswerProps) {
  const [path, setPath] = useState<number[]>([]);
  const [focusedCell, setFocusedCell] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const found = new Set(search.found.flatMap(({ cells }) => cells));

  function chooseCell(index: number) {
    if (busy) return;
    setPath((current) => {
      const last = current.at(-1);
      if (last === index) return current.slice(0, -1);
      if (last === undefined) return [index];
      if (
        current.length >= maxWordSearchLength ||
        current.includes(index) ||
        !areWordSearchNeighbors(index, last)
      )
        return current;
      return [...current, index];
    });
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let destination = index;
    if (event.key === 'ArrowLeft' && index % wordSearchSize > 0) destination--;
    if (
      event.key === 'ArrowRight' &&
      index % wordSearchSize < wordSearchSize - 1
    )
      destination++;
    if (event.key === 'ArrowUp') destination -= wordSearchSize;
    if (event.key === 'ArrowDown') destination += wordSearchSize;
    if (
      destination === index ||
      destination < 0 ||
      destination >= search.cells.length
    )
      return;
    event.preventDefault();
    grid.current
      ?.querySelector<HTMLButtonElement>(`[data-cell="${destination}"]`)
      ?.focus();
  }

  function send() {
    if (busy || path.length < 2) return;
    onAnswer(path.join(','));
    setPath([]);
  }

  return (
    <div className={styles.answer}>
      <p>Выбирай соседние буквы по горизонтали или вертикали.</p>
      <div
        ref={grid}
        className={styles.grid}
        role="group"
        aria-label="Сетка букв"
      >
        {search.cells.map((letter, index) => {
          const row = Math.floor(index / wordSearchSize) + 1;
          const column = (index % wordSearchSize) + 1;
          return (
            <button
              key={index}
              type="button"
              className={styles.cell}
              data-cell={index}
              data-found={found.has(index)}
              aria-label={`Буква ${letter}, ряд ${row}, столбец ${column}`}
              aria-pressed={path.includes(index)}
              tabIndex={index === focusedCell ? 0 : -1}
              onFocus={() => setFocusedCell(index)}
              onClick={() => chooseCell(index)}
              onKeyDown={(event) => moveFocus(event, index)}
            >
              {letter}
            </button>
          );
        })}
      </div>
      <div className={styles.actions}>
        <p aria-live="polite">
          {path.map((index) => search.cells[index]).join('')}
        </p>
        <Button onClick={send} disabled={busy || path.length < 2}>
          Проверить слово
        </Button>
        <button
          type="button"
          className={styles.reset}
          disabled={busy || !path.length}
          onClick={() => setPath([])}
        >
          Сбросить выбор
        </button>
      </div>
      <p role="status">
        Найдено {search.found.length} из {search.total}.
      </p>
      {search.found.length > 0 && (
        <ul className={styles.found}>
          {search.found.map(({ title }) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
