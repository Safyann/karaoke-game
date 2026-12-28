import { audioUrl } from '../../../entities/song';
import type { Song } from '../../../entities/song';
import styles from './LibraryPage.module.css';

const kindLabels = {
  track: 'Основной трек',
  excerpt: 'Отрывок',
  backing: 'Минусовка',
  vocal: 'Вокальный фрагмент',
};

export function SongCard({ song }: { song: Song }) {
  return (
    <li className={styles.card}>
      <h3>{song.title}</h3>
      {song.artist && <p>{song.artist}</p>}
      {song.assets.map((asset) => (
        <div key={asset.id} className={styles.audio}>
          <p>
            {kindLabels[asset.kind]} · {asset.name}
          </p>
          <audio
            controls
            preload="none"
            aria-label={`${kindLabels[asset.kind]}: ${asset.name}`}
            src={audioUrl(song.id, asset.id)}
          />
        </div>
      ))}
      {song.lyrics && (
        <details>
          <summary>Текст песни</summary>
          <p className={styles.lyrics}>{song.lyrics}</p>
        </details>
      )}
    </li>
  );
}
