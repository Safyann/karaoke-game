import { auctionBidOptions } from '../../../../shared/game/seconds-auction';
import type { Round } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

export function AuctionStatus({
  round,
  onBid,
  busy = false,
}: {
  round: Round;
  onBid?: (seconds: number) => void;
  busy?: boolean;
}) {
  const { auction } = round;
  if (!auction) {
    return null;
  }
  if (auction.stage === 'bidding') {
    return (
      <>
        <p>
          Выберите самый короткий отрывок, по которому сможете узнать песню.
        </p>
        <p role="status">
          Ставки сделали {auction.bidCount} из {auction.entrantCount}
        </p>
        {onBid && auction.ownBid !== undefined && (
          <p role="status">Ставка принята — {auction.ownBid} с.</p>
        )}
        {onBid && auction.canBid && (
          <div
            className={styles.answerChoices}
            role="group"
            aria-label="Ставка"
          >
            {auctionBidOptions.map((seconds) => (
              <Button
                key={seconds}
                disabled={busy}
                onClick={() => onBid(seconds)}
              >
                {seconds} с
              </Button>
            ))}
          </div>
        )}
      </>
    );
  }
  if (auction.stage === 'result') {
    if (auction.winner) {
      return <p role="status">{auction.winner} получает 1 балл.</p>;
    }
    return (
      <p role="status">
        {auction.bidCount ? 'Песню не угадали.' : 'Ставок не было.'}
      </p>
    );
  }
  const { current } = auction;
  if (!current) {
    return null;
  }
  return (
    <p role="status">
      <strong>{current.label}</strong> · {current.seconds} с.
      {auction.stage === 'guess' &&
        onBid &&
        round.phase === 'answering' &&
        round.eligible &&
        ' Назови песню.'}
    </p>
  );
}
