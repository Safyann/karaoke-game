import type { WordSearchProgress } from '../../../../shared/game/word-search';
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
