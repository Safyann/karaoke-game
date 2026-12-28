import type { ArtistMatchBoard } from '../../../../shared/game/artist-match';
import styles from './ArtistMatch.module.css';

export function ArtistMatchOptions({ board }: { board: ArtistMatchBoard }) {
  return (
    <div className={styles.columns}>
      <section className={styles.column}>
        <h3>Песни</h3>
        <ul>
          {board.titles.map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      </section>
      <section className={styles.column}>
        <h3>Исполнители</h3>
        <ul>
          {board.artists.map((artist) => (
            <li key={artist}>{artist}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
