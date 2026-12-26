import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import {
  joinRoom,
  readPlayerRoom,
  restoreSession,
  sendVolumeLevel,
  submitAnswer,
  useRoomSync,
} from '../../../entities/room';
import type { PlayerSession } from '../../../entities/room';
import { Button, Field } from '../../../shared/ui';
import { PlayerVoiceRound } from '../../../widgets/voice-round';
import { RoomRoster } from '../../../widgets/room-roster';
import styles from './PlayerPage.module.css';

function JoinedPlayer({
  session,
  onReturn,
}: {
  session: PlayerSession;
  onReturn: () => void;
}) {
  const read = useCallback(
    (signal: AbortSignal) => readPlayerRoom(session, signal),
    [session],
  );
  const sampleVolume = useCallback(
    (roundId: string, question: number, level: number) =>
      sendVolumeLevel(session, roundId, question, level),
    [session],
  );
  const { snapshot, connectionError, actionError, busy, mutate } = useRoomSync(
    null,
    read,
  );
  const team = snapshot?.player.team;
  const score = team
    ? (snapshot?.players ?? []).reduce(
        (total, player) => total + (player.team === team ? player.score : 0),
        0,
      )
    : (snapshot?.player.score ?? 0);
  return (
    <>
      <h1>Ты в игре!</h1>
      <p>
        Твоё имя на общем экране — <strong>{session.name}</strong>.
      </p>
      {snapshot && <p>{snapshot.themeTitle}</p>}
      {team && <p>Твоя команда: {team}</p>}
      {snapshot && (
        <>
          <PlayerVoiceRound
            round={snapshot.round}
            score={score}
            team={team}
            busy={busy}
            onVolumeSample={sampleVolume}
            onAnswer={(answer, selectedWord) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, answer, selectedWord),
              );
            }}
          />
          {snapshot.players && (
            <RoomRoster
              players={snapshot.players}
              phase={snapshot.round.phase}
              roundEnd={snapshot.round.roundEnd}
            />
          )}
        </>
      )}
      {(connectionError || actionError) && (
        <p role="status">{connectionError || actionError}</p>
      )}
      {connectionError && (
        <Button onClick={onReturn}>Вернуться ко входу</Button>
      )}
    </>
  );
}

export function PlayerPage() {
  const invitation = new URLSearchParams(location.search).get('room') ?? '';
  const [session, setSession] = useState(() => restoreSession(invitation));
  const [code, setCode] = useState(
    session?.code ?? (/^\d{6}$/.test(invitation) ? invitation : ''),
  );
  const [name, setName] = useState(session?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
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
    <section className={styles.panel}>
      {session ? (
        <JoinedPlayer session={session} onReturn={() => setSession(null)} />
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
              placeholder="Как тебя зовут?"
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
