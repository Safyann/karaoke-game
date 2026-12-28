import { useState } from 'react';
import { maxSongTitleLength } from '../../../../shared/game/song-clip';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

export function SongPairAnswer({
  busy,
  onAnswer,
}: {
  busy: boolean;
  onAnswer: (answer: string) => void;
}) {
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const answer = [first.trim(), second.trim()].filter(Boolean).join('\n');

  return (
    <form
      className={styles.answerChoices}
      onSubmit={(event) => {
        event.preventDefault();
        if (answer && !busy) {
          onAnswer(answer);
        }
      }}
    >
      <Field
        id="first-song-title"
        label="Название первой песни"
        maxLength={maxSongTitleLength}
        value={first}
        onChange={(event) => setFirst(event.currentTarget.value)}
      />
      <Field
        id="second-song-title"
        label="Название второй песни"
        maxLength={maxSongTitleLength}
        value={second}
        onChange={(event) => setSecond(event.currentTarget.value)}
      />
      <Button type="submit" disabled={busy || !answer}>
        Отправить ответ
      </Button>
    </form>
  );
}
