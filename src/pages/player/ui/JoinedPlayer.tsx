import { useCallback } from 'react';
import {
  readPlayerRoom,
  sendVolumeLevel,
  submitAnswer,
  useRoomSync,
} from '../../../entities/room';
import type { PlayerSession } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import { PlayerVoiceRound } from '../../../widgets/voice-round';
import { RoomRoster } from '../../../widgets/room-roster';
import styles from './PlayerPage.module.css';

export function JoinedPlayer({
  session,
  publicGame,
  onReturn,
}: {
  session: PlayerSession;
  publicGame: boolean;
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
    publicGame,
  );
  const team = snapshot?.player.team;
  const score = team
    ? (snapshot?.players ?? []).reduce(
        (total, player) => total + (player.team === team ? player.score : 0),
        0,
      )
    : (snapshot?.player.score ?? 0);
  const phase = snapshot?.round.phase;
  const showRoster =
    phase === 'waiting' ||
    (phase === 'finished' &&
      (!snapshot?.round.karaokeGaps || snapshot.round.total > 1)) ||
    phase === 'round-ended' ||
    (phase === 'revealed' &&
      !snapshot?.round.karaokeGaps &&
      snapshot?.round.roundEnd &&
      !snapshot.round.blitz?.pending);
  return (
    <>
      <div className={styles.playerIdentity}>
        <strong>{session.name}</strong>
        {team && <span>Команда {team}</span>}
      </div>
      {snapshot && phase === 'waiting' && <h1>{snapshot.themeTitle}</h1>}
      {!snapshot && !connectionError && <p role="status">Подключаемся…</p>}
      {snapshot && (
        <>
          <PlayerVoiceRound
            round={snapshot.round}
            score={score}
            team={team}
            busy={busy}
            onVolumeSample={sampleVolume}
            onFinalStake={(finalStake) =>
              void mutate(() =>
                submitAnswer(session, snapshot.round, { finalStake }),
              )
            }
            onHallChoice={(hallChoice, hallStage) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, {
                  hallChoice,
                  hallStage,
                }),
              );
            }}
            onBlitzSubmit={(title) =>
              mutate(() => submitAnswer(session, snapshot.round, title))
            }
            onBingoMark={(bingoCell, bingoDraw) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, { bingoCell, bingoDraw }),
              );
            }}
            onBid={(bidSeconds) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, { bidSeconds }),
              );
            }}
            onLineVote={(lineVote) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, { lineVote }),
              );
            }}
            onAnswer={(answer, selectedWord) => {
              void mutate(() =>
                submitAnswer(session, snapshot.round, answer, selectedWord),
              );
            }}
          />
          {showRoster && snapshot.players && (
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
