import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { saveSong } from '../../../entities/song';
import type { Song } from '../../../entities/song';
import { Button, Field } from '../../../shared/ui';
import styles from './AddSongForm.module.css';

const audioFormats = '.mp3,.wav,.m4a,.aac,.ogg,.opus,.flac,.webm';

export function AddSongForm({ onSaved }: { onSaved: (song: Song) => void }) {
  const [lyrics, setLyrics] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function importLyrics(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file || busy) return;
    if (file.size > 120000) {
      setMessage('Текст должен содержать до 30 000 символов.');
      return;
    }
    try {
      const text = await file.text();
      if (text.length > 30000) {
        setMessage('Текст должен содержать до 30 000 символов.');
        return;
      }
      setLyrics(text);
      setMessage('Текст загружен.');
    } catch {
      setMessage('Не удалось открыть файл с текстом.');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage('');
    try {
      const song = await saveSong(data);
      form.reset();
      setLyrics('');
      setMessage(`«${song.title}» добавлена.`);
      onSaved(song);
    } catch (failure) {
      setMessage((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      <h2>Добавить песню</h2>
      <fieldset disabled={busy}>
        <Field
          id="song-title"
          label="Название песни"
          name="title"
          maxLength={120}
          required
        />
        <Field
          id="song-artist"
          label="Исполнитель"
          name="artist"
          maxLength={120}
        />
        <Field
          id="song-track"
          label="Основной трек"
          name="track"
          type="file"
          accept={audioFormats}
        />
        <Field
          id="song-excerpt"
          label="Отрывки"
          name="excerpt"
          type="file"
          accept={audioFormats}
          multiple
        />
        <Field
          id="song-backing"
          label="Минусовка"
          name="backing"
          type="file"
          accept={audioFormats}
        />
        <label className={styles.lyrics} htmlFor="lyrics">
          Текст песни
          <textarea
            id="lyrics"
            name="lyrics"
            rows={6}
            maxLength={30000}
            value={lyrics}
            onChange={(event) => setLyrics(event.currentTarget.value)}
          />
        </label>
        <Field
          id="lyrics-file"
          label="Загрузить текст из .txt (UTF-8)"
          type="file"
          accept=".txt,text/plain"
          onChange={(event) => void importLyrics(event)}
        />
        <p>
          До 100 МБ на песню. Можно сохранить только текст или добавить до 12
          отрывков.
        </p>
        <Button type="submit">{busy ? 'Загрузка…' : 'Сохранить песню'}</Button>
      </fieldset>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
