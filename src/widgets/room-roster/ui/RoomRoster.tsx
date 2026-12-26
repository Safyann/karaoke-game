import type { Player, Round } from '../../../entities/room';
import styles from './RoomRoster.module.css';

interface RoomRosterProps {
  players: Player[];
  phase: Round['phase'];
  roundEnd?: boolean;
}

export function RoomRoster({ players, phase, roundEnd }: RoomRosterProps) {
  const finished = phase === 'finished';
  const showScores = phase !== 'waiting';
  const intermission = phase === 'revealed' && roundEnd;
  const ordered =
    finished || intermission
      ? [...players].sort((a, b) => b.score - a.score || a.number - b.number)
      : players;
  return (
    <section className={styles.roster} aria-labelledby="roster-title">
      <div className={styles.rosterHeading}>
        <h2 id="roster-title">
          {finished
            ? 'Итоги игры'
            : intermission
              ? 'Счёт после раунда'
              : 'Игроки'}
        </h2>
        <span className={styles.count} id="player-count" aria-live="polite">
          {players.length}
        </span>
      </div>
      {players.length === 0 && <p>Здесь появятся подключившиеся игроки.</p>}
      {players.length > 0 && (
        <ul className={styles.players} id="players" role="list">
          {ordered.map(({ number, name, score }) => (
            <li key={number}>
              <span className={styles.number} aria-hidden="true">
                {String(number).padStart(2, '0')}
              </span>
              <span>{name}</span>
              {showScores && (
                <span
                  className={styles.score}
                  data-score
                  aria-label={`Баллы: ${score}`}
                >
                  {score}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
