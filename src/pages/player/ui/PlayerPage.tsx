import { useState } from 'react';
import type { SubmitEvent } from 'react';
import { joinRoom, restoreSession } from '../../../entities/room';
import { Button, Field } from '../../../shared/ui';
import styles from './PlayerPage.module.css';
import { JoinedPlayer } from './JoinedPlayer';

export function PlayerPage({ publicGame }: { publicGame: boolean }) {
  const invitation = new URLSearchParams(location.search).get('room') ?? '';
  const [session, setSession] = useState(() => restoreSession(invitation));
  const [code, setCode] = useState(
    session?.code ?? (/^\d{6}$/.test(invitation) ? invitation : ''),
  );
  const [name, setName] = useState(session?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function join(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      setSession(await joinRoom(code, name.trim()));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={session ? styles.joined : styles.panel}>
      {session ? (
        <JoinedPlayer
          session={session}
          publicGame={publicGame}
          onReturn={() => setSession(null)}
        />
      ) : (
        <>
          <h1>Вход в игру</h1>
          <form className={styles.form} onSubmit={(event) => void join(event)}>
            <Field
              id="code"
              label="Код комнаты"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              value={code}
              onChange={(event) => setCode(event.currentTarget.value)}
              placeholder="6 цифр"
              required
            />
            <Field
              id="name"
              label="Твоё имя"
              autoComplete="nickname"
              maxLength={24}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
              required
            />
            <Button type="submit" disabled={busy}>
              Войти в комнату
            </Button>
          </form>
          {(error || busy) && <p role="status">{error || 'Подключаемся…'}</p>}
        </>
      )}
    </section>
  );
}
