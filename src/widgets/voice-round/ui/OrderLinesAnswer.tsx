import { useState } from 'react';
import { Button } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

const songPositions = ['Начало', 'Середина', 'Финал'];

interface OrderLinesAnswerProps {
  lines: readonly string[];
  busy: boolean;
  item?: 'line' | 'clip' | 'song';
  onAnswer: (answer: string) => void;
}

export function OrderLinesAnswer({
  lines,
  busy,
  item = 'line',
  onAnswer,
}: OrderLinesAnswerProps) {
  const [orderedLines, setOrderedLines] = useState(() => [...lines]);
  const audio = item === 'clip';
  const itemLabel = { line: 'строку', clip: 'фрагмент', song: 'песню' }[item];
  const listLabel = {
    line: 'Твой порядок строк',
    clip: 'Твой порядок фрагментов',
    song: 'Твой порядок песен',
  }[item];

  function moveLine(line: string, offset: -1 | 1) {
    setOrderedLines((current) => {
      const index = current.indexOf(line);
      const destination = index + offset;
      if (destination < 0 || destination >= current.length) {
        return current;
      }
      const next = [...current];
      [next[index], next[destination]] = [next[destination], next[index]];
      return next;
    });
  }

  return (
    <div className={styles.answerChoices}>
      <ol
        className={audio ? styles.momentOrder : styles.orderLines}
        aria-label={listLabel}
        role={audio ? 'list' : undefined}
      >
        {orderedLines.map((line, index) => (
          <li key={line}>
            <div className={styles.orderLine}>
              <span>
                {audio && (
                  <small className={styles.momentPosition}>
                    {songPositions[index]}
                  </small>
                )}
                {line}
              </span>
              <div className={styles.orderActions}>
                <button
                  type="button"
                  aria-label={`Поднять ${itemLabel} «${line}»`}
                  aria-disabled={index === 0}
                  disabled={busy}
                  onClick={() => moveLine(line, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  aria-label={`Опустить ${itemLabel} «${line}»`}
                  aria-disabled={index === orderedLines.length - 1}
                  disabled={busy}
                  onClick={() => moveLine(line, 1)}
                >
                  ↓
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <Button disabled={busy} onClick={() => onAnswer(orderedLines.join('\n'))}>
        Отправить порядок
      </Button>
    </div>
  );
}
