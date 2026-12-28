import type { ArtistPair } from '../../../../shared/game/artist-match';
import styles from './ArtistMatch.module.css';

export function SongCredits({
  songs,
  label,
}: {
  songs: readonly ArtistPair[];
  label: string;
}) {
  return (
    <dl className={styles.solution} aria-label={label}>
      {songs.map(({ title, artist }) => (
        <div key={JSON.stringify([title, artist])}>
          <dt>{title}</dt>
          <dd>{artist}</dd>
        </div>
      ))}
    </dl>
  );
}
