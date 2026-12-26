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
  const teamScores = new Map<number, number>();
  for (const { team, score } of players) {
    if (team) teamScores.set(team, (teamScores.get(team) ?? 0) + score);
  }
  const teams = [...teamScores].sort(
    ([firstTeam, firstScore], [secondTeam, secondScore]) =>
      (finished || intermission ? secondScore - firstScore : 0) ||
      firstTeam - secondTeam,
  );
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
      {showScores && teams.length > 0 && (
        <ul className={styles.players} aria-label="Счёт команд" role="list">
          {teams.map(([team, score]) => (
            <li key={team}>
              <span>Команда {team}</span>
              <span className={styles.score}>{score}</span>
            </li>
          ))}
        </ul>
      )}
      {players.length > 0 && (
        <ul className={styles.players} id="players" role="list">
          {ordered.map(({ number, name, score, team }) => (
            <li key={number}>
              <span className={styles.number} aria-hidden="true">
                {String(number).padStart(2, '0')}
              </span>
              <span>{name}</span>
              {team && <span className={styles.score}>Команда {team}</span>}
              {showScores && !team && (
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
