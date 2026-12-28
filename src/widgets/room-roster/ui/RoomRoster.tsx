import type { Player, Round } from '../../../entities/room';
import styles from './RoomRoster.module.css';

interface RoomRosterProps {
  players: Player[];
  phase: Round['phase'];
  roundEnd?: boolean;
}

interface Standing {
  id: number;
  name: string;
  score: number;
  members?: string;
}

function FinalStandings({
  rows,
  teamGame,
}: {
  rows: Standing[];
  teamGame: boolean;
}) {
  return (
    <table className={styles.standings} aria-labelledby="roster-title">
      <thead>
        <tr>
          <th scope="col">Место</th>
          <th scope="col">{teamGame ? 'Команда' : 'Игрок'}</th>
          <th scope="col">Баллы</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ id, name, score, members }) => (
          <tr key={id}>
            <td>{rows.findIndex((entry) => entry.score === score) + 1}</td>
            <th scope="row">
              {name}
              {members && <small>{members}</small>}
            </th>
            <td className={styles.score} data-score>
              {score}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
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
  const teamGame = teams.length > 0;
  const standings: Standing[] = teamGame
    ? teams.map(([id, score]) => ({
        id,
        name: `Команда ${id}`,
        score,
        members: players
          .filter(({ team }) => team === id)
          .map(({ name }) => name)
          .join(', '),
      }))
    : ordered.map(({ number, name, score }) => ({ id: number, name, score }));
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
        {!finished && (
          <span className={styles.count} id="player-count" aria-live="polite">
            {players.length}
          </span>
        )}
      </div>
      {players.length === 0 && <p>Здесь появятся подключившиеся игроки.</p>}
      {finished && standings.length > 0 && (
        <FinalStandings rows={standings} teamGame={teamGame} />
      )}
      {!finished && showScores && teamGame && (
        <ul className={styles.players} aria-label="Счёт команд" role="list">
          {teams.map(([team, score]) => (
            <li key={team}>
              <span>Команда {team}</span>
              <span className={styles.score}>{score}</span>
            </li>
          ))}
        </ul>
      )}
      {!finished && players.length > 0 && (
        <ul className={styles.players} id="players" role="list">
          {ordered.map(({ number, name, score, team }) => (
            <li key={number}>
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
