import { useState } from 'react';
import type { Song } from '../../../entities/song';
import styles from './EditGameForm.module.css';

interface SongSelectProps {
  label: string;
  songs: readonly Song[];
  value: string;
  required?: boolean;
  emptyLabel?: string;
  unavailableIds?: readonly string[];
  onChange: (songId: string) => void;
}

function normalizeSearch(value: string) {
  return value.toLowerCase().replaceAll('ё', 'е');
}

export function SongSelect({
  label,
  songs,
  value,
  required,
  emptyLabel = 'Выберите песню',
  unavailableIds = [],
  onChange,
}: SongSelectProps) {
  const [query, setQuery] = useState('');
  const words = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
  const matches = words.length
    ? songs.filter(({ title, artist }) => {
        const searchable = normalizeSearch(`${title} ${artist}`);
        return words.every((word) => searchable.includes(word));
      })
    : songs;
  const selected = songs.find(({ id }) => id === value);
  // Keep the current choice available when a new search hides it.
  const pinned = selected && !matches.includes(selected) ? selected : undefined;

  return (
    <div className={styles.songPicker}>
      <label className={styles.field}>
        Поиск
        <input
          type="search"
          aria-label={`Поиск · ${label}`}
          placeholder="Название или исполнитель"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
            }
          }}
        />
      </label>
      <label className={styles.field}>
        {label}
        <select
          required={required}
          value={value}
          onChange={(event) => {
            onChange(event.currentTarget.value);
            setQuery('');
          }}
        >
          <option value="">{emptyLabel}</option>
          {(pinned ? [pinned, ...matches] : matches).map(
            ({ id, title, artist }) => (
              <option
                key={id}
                value={id}
                disabled={unavailableIds.includes(id)}
              >
                {title}
                {artist ? ` · ${artist}` : ''}
              </option>
            ),
          )}
        </select>
      </label>
      {words.length > 0 && (
        <small role="status">
          {matches.length ? `Найдено: ${matches.length}` : 'Песни не найдены'}
        </small>
      )}
    </div>
  );
}
