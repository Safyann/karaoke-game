import { useState } from 'react';
import type {
  ArtistMatchBoard,
  ArtistPair,
} from '../../../../shared/game/artist-match';
import { Button } from '../../../shared/ui';
import styles from './ArtistMatch.module.css';

export function ArtistMatchAnswer({
  board,
  busy,
  onAnswer,
}: {
  board: ArtistMatchBoard;
  busy: boolean;
  onAnswer: (answer: string) => void;
}) {
  const [selected, select] = useState<number>();
  const [pairs, setPairs] = useState<(number | undefined)[]>(() =>
    board.titles.map(() => undefined),
  );
  const complete = pairs.every((artist) => artist !== undefined);

  function match(artist: number) {
    if (selected === undefined) return;
    setPairs((current) =>
      current.map((choice, index) => {
        if (index === selected) return artist;
        return choice === artist ? undefined : choice;
      }),
    );
    select(undefined);
  }

  return (
    <div className={styles.answer}>
      <div className={styles.columns}>
        <section className={styles.column} aria-label="Песни">
          <h3>Песни</h3>
          {board.titles.map((title, index) => {
            const artist = pairs[index];
            return (
              <button
                key={title}
                type="button"
                aria-pressed={selected === index}
                disabled={busy}
                onClick={() => select(selected === index ? undefined : index)}
              >
                {title}
                {artist !== undefined && <small>{board.artists[artist]}</small>}
              </button>
            );
          })}
        </section>
        <section className={styles.column} aria-label="Исполнители">
          <h3>Исполнители</h3>
          {board.artists.map((artist, index) => (
            <button
              key={artist}
              type="button"
              data-matched={pairs.includes(index)}
              disabled={busy || selected === undefined}
              onClick={() => match(index)}
            >
              {artist}
            </button>
          ))}
        </section>
      </div>
      <Button
        disabled={busy || !complete}
        onClick={() => onAnswer(pairs.join(','))}
      >
        Отправить пары
      </Button>
    </div>
  );
}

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
