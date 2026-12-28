import type { Round } from '../../../entities/room';
import styles from './VoiceRound.module.css';
import { WagerForm } from './WagerForm';

export function FinalWagerBoard({
  round,
  busy,
  onStake,
}: {
  round: Round;
  busy: boolean;
  onStake?: (stake: number) => void;
}) {
  const { wager } = round;
  if (!wager) {
    return null;
  }
  if (round.phase === 'revealed') {
    return (
      <div>
        <p>
          Песня «{round.answer}»{round.songArtist && ' · ' + round.songArtist}
        </p>
        <ul className={styles.orderLines} aria-label="Результаты ставок">
          {wager.results?.map(({ label, stake, delta }, index) => (
            <li key={index}>
              <strong>{label}</strong> · ставка {stake} · {delta > 0 ? '+' : ''}
              {delta} баллов
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (wager.stage === 'bet') {
    return (
      <div>
        <p>
          Выберите, сколько баллов поставить. Верный ответ добавляет ставку,
          ошибка или пропуск ответа списывает её.
        </p>
        {onStake && wager.available !== undefined && (
          <p>Доступно баллов · {wager.available}</p>
        )}
        {onStake && wager.canSubmit && (
          <WagerForm
            available={wager.available ?? 0}
            busy={busy}
            onStake={onStake}
          />
        )}
        {onStake && wager.stake !== undefined && (
          <p role="status">Ставка принята · {wager.stake}</p>
        )}
        {!onStake && (
          <p role="status">
            Ставки сделали {wager.responses} из {wager.participants}
          </p>
        )}
      </div>
    );
  }
  return (
    <div>
      {wager.stage === 'clip' && (
        <p role="status">Ставки закрыты. Слушайте фрагмент.</p>
      )}
      {wager.stage === 'guess' && !onStake && (
        <p role="status">
          Ответили {wager.responses} из {wager.participants}
        </p>
      )}
      {wager.stage === 'guess' && onStake && !wager.canSubmit && (
        <p role="status">Дождитесь результатов.</p>
      )}
    </div>
  );
}
