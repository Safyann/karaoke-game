import styles from './RoomRoster.module.css';

export interface Standing {
  id: number;
  name: string;
  score: number;
  members?: string;
}

export function FinalStandings({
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
