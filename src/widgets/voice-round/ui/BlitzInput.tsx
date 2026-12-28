import { useState } from 'react';
import { maxSongTitleLength } from '../../../../shared/game/song-clip';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

export function BlitzInput({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (title: string) => Promise<boolean>;
}) {
  const [title, setTitle] = useState('');
  return (
    <form
      className={styles.answerChoices}
      onSubmit={async (event) => {
        event.preventDefault();
        if (title.trim() && !busy && (await onSubmit(title.trim()))) {
          setTitle('');
        }
      }}
    >
      <Field
        id="blitz-title"
        label="Название песни"
        maxLength={maxSongTitleLength}
        required
        readOnly={busy}
        value={title}
        onChange={(event) => setTitle(event.currentTarget.value)}
      />
      <Button type="submit" disabled={busy || !title.trim()}>
        Добавить песню
      </Button>
    </form>
  );
}
