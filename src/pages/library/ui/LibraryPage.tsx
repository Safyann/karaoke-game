import { useEffect, useState } from 'react';
import { loadSongs } from '../../../entities/song';
import type { Song } from '../../../entities/song';
import { AddSongForm } from '../../../features/add-song';
import styles from './LibraryPage.module.css';
import { SongCard } from './SongCard';

export function LibraryPage({ maxUpload }: { maxUpload: number }) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void loadSongs(controller.signal).then(
      (existing) => {
        if (controller.signal.aborted) {
          return;
        }
        setSongs((current) => [
          ...current,
          ...existing.filter(
            ({ id }) => !current.some((song) => song.id === id),
          ),
        ]);
        setLoading(false);
      },
      (failure: Error) => {
        if (controller.signal.aborted) {
          return;
        }
        setError(failure.message);
        setLoading(false);
      },
    );
    return () => controller.abort();
  }, []);

  return (
    <div className={styles.layout}>
      <h1>Фонотека</h1>
      <AddSongForm
        maxUpload={maxUpload}
        onSaved={(song) => setSongs((current) => [song, ...current])}
      />
      <section className={styles.songs} aria-labelledby="songs-title">
        <h2 id="songs-title">Песни</h2>
        {loading && <p role="status">Загружаем фонотеку…</p>}
        {error && <p role="status">{error}</p>}
        {!loading && !error && !songs.length && <p>Добавьте первую песню.</p>}
        <ul role="list">
          {songs.map((song) => (
            <SongCard key={song.id} song={song} />
          ))}
        </ul>
      </section>
    </div>
  );
}
