import { useState } from 'react';
import { maxSongTitleLength } from '../../../../shared/game/song-clip';
import type { Round } from '../../../entities/room';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

const reviewLabels = {
  pending: 'На проверке',
  accepted: 'Засчитано',
  rejected: 'Отклонено',
};

function BlitzInput({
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
        if (title.trim() && !busy && (await onSubmit(title.trim())))
          setTitle('');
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

export function TopicBlitz({
  round,
  busy,
  onSubmit,
  onReview,
}: {
  round: Round;
  busy: boolean;
  onSubmit?: (title: string) => Promise<boolean>;
  onReview?: (id: number, accepted: boolean) => void;
}) {
  const { blitz } = round;
  if (!blitz) return null;
  return (
    <div>
      {round.phase === 'answering' && (
        <>
          {onSubmit && round.eligible && (
            <BlitzInput key={round.question} busy={busy} onSubmit={onSubmit} />
          )}
          {!onSubmit && <p role="status">Названо песен: {blitz.total}.</p>}
        </>
      )}
      {round.phase === 'revealed' && (
        <>
          <p role="status">
            {blitz.pending
              ? 'Ведущий проверяет ответы.'
              : 'Проверка завершена.'}
          </p>
          {blitz.examples?.length ? (
            <details>
              <summary>Примеры песен из фонотеки</summary>
              <ul>
                {blitz.examples.map(({ title, artist }) => (
                  <li key={title + artist}>
                    {title}
                    {artist && ' · ' + artist}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      )}
      {blitz.entries.length > 0 && (
        <ol className={styles.orderLines} aria-label="Ответы блица">
          {blitz.entries.map(({ id, title, entrant, status }) => (
            <li key={id} className={styles.blitzEntry}>
              <strong>{title}</strong>
              {onReview && <span> · {entrant}</span>}
              {onReview && status === 'pending' ? (
                <div
                  className={styles.statusBar}
                  role="group"
                  aria-label={title}
                >
                  <Button disabled={busy} onClick={() => onReview(id, true)}>
                    Засчитать
                  </Button>
                  <Button disabled={busy} onClick={() => onReview(id, false)}>
                    Отклонить
                  </Button>
                </div>
              ) : (
                <span> · {reviewLabels[status]}</span>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
