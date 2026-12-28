import type { HallStage } from '../../../../shared/game/hall-answer';
import type { Round } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

export function HallAnswerBoard({
  round,
  onChoice,
  busy = false,
}: {
  round: Round;
  onChoice?: (option: number, stage: HallStage) => void;
  busy?: boolean;
}) {
  const { hall } = round;
  if (!hall) {
    return null;
  }
  const { stage, songs, results } = hall;
  const instruction =
    stage === 'survey'
      ? 'Опрос зала. Выберите свой вариант.'
      : 'Угадайте, какой вариант собрал больше всего голосов.';

  if (results) {
    return (
      <div>
        <p role="status">
          {results.leaders.length
            ? 'Результаты опроса'
            : 'Зал не проголосовал.'}
        </p>
        <ol className={styles.orderLines} aria-label="Результаты опроса">
          {songs.map(({ title, artist }, index) => (
            <li key={index}>
              <strong>{title}</strong>
              {artist && ' · ' + artist} · Голосов {results.votes[index]}
              {results.leaders.includes(index) && ' · Самый популярный ответ'}
            </li>
          ))}
        </ol>
        {onChoice &&
          hall.ownChoice !== undefined &&
          results.leaders.length > 0 && (
            <p>
              {results.leaders.includes(hall.ownChoice)
                ? 'Угадано! +1 балл.'
                : 'Зал выбрал другой вариант.'}
            </p>
          )}
      </div>
    );
  }
  if (stage === 'result') {
    return null;
  }

  return (
    <div>
      <p role="status">{instruction}</p>
      <p aria-live="polite">
        Ответили {hall.responses} из {hall.participants}
      </p>
      <div
        className={styles.answerChoices}
        role="group"
        aria-label={
          stage === 'survey' ? 'Ответы опроса' : 'Варианты для ответа'
        }
      >
        {songs.map(({ title, artist }, index) =>
          onChoice && hall.canChoose ? (
            <Button
              key={index}
              disabled={busy}
              onClick={() => onChoice(index, stage)}
            >
              {title}
              {artist && ' · ' + artist}
            </Button>
          ) : (
            <span key={index}>
              {title}
              {artist && ' · ' + artist}
            </span>
          ),
        )}
      </div>
      {onChoice && hall.ownChoice !== undefined && (
        <p role="status">Выбор принят.</p>
      )}
    </div>
  );
}
