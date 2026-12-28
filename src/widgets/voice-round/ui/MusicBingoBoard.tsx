import type { Round } from '../../../entities/room';
import styles from './VoiceRound.module.css';

export function MusicBingoBoard({
  round,
  onMark,
  busy = false,
}: {
  round: Round;
  onMark?: (cell: number, draw: number) => void;
  busy?: boolean;
}) {
  const { bingo } = round;
  if (!bingo) {
    return null;
  }
  let cue = 'Слушайте фрагмент.';
  if (round.phase === 'answering') {
    cue = onMark
      ? 'Какую песню вы услышали? Нажмите на её клетку.'
      : 'Игроки отмечают услышанную песню.';
    if (bingo.feedback === 'correct') {
      cue = 'Песня отмечена.';
    }
    if (bingo.feedback === 'wrong') {
      cue = 'Звучала другая песня. Дождитесь следующего фрагмента.';
    }
    if (onMark && !bingo.card) {
      cue = 'В этом раунде можно наблюдать за игрой.';
    }
  } else if (round.phase === 'revealed') {
    cue = bingo.winner
      ? 'Бинго! ' + bingo.winner + ' получает 1 балл.'
      : 'Никто не закрыл линию.';
  }
  return (
    <div>
      <p>
        Песня {bingo.draw} из {bingo.total}
      </p>
      <p role="status">{cue}</p>
      {round.phase === 'answering' && !onMark && (
        <p aria-live="polite">
          Отметили {bingo.answered} из {bingo.entrants}
        </p>
      )}
      {onMark && bingo.card && (
        <div
          className={styles.bingoCard}
          role="group"
          aria-label="Карточка музыкального бинго"
        >
          {bingo.card.map(({ title, artist, marked, winning }, cell) => (
            <button
              key={cell}
              type="button"
              className={[
                styles.bingoCell,
                marked && styles.bingoMarked,
                winning && styles.bingoWinning,
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={marked}
              disabled={busy || marked || !bingo.canMark}
              onClick={() => onMark(cell, bingo.draw)}
            >
              <strong>{title}</strong>
              {artist && <small>{artist}</small>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
