import { useId } from 'react';
import { splitWordParts } from '../../../shared/game/word-parts';
import styles from './WordLine.module.css';

interface WordLineProps {
  line: string;
  selected?: number;
  highlight?: number;
  disabled?: boolean;
  onSelect?: (index: number) => void;
}

export function WordLine({
  line,
  selected,
  highlight,
  disabled,
  onSelect,
}: WordLineProps) {
  const name = useId();
  return (
    <span
      className={styles.line}
      role={onSelect ? 'radiogroup' : undefined}
      aria-label={onSelect ? 'Слова в строке' : undefined}
    >
      {splitWordParts(line).map(({ text, wordIndex }, index) => {
        if (wordIndex !== undefined && onSelect) {
          return (
            <label className={styles.choice} key={index}>
              <input
                type="radio"
                name={name}
                checked={selected === wordIndex}
                disabled={disabled}
                aria-label={`Слово ${wordIndex + 1} — ${text}`}
                onChange={() => onSelect(wordIndex)}
              />
              <span>{text}</span>
            </label>
          );
        }
        if (wordIndex !== undefined && wordIndex === highlight) {
          return (
            <mark className={styles.highlight} key={index}>
              {text}
            </mark>
          );
        }
        return <span key={index}>{text}</span>;
      })}
    </span>
  );
}
