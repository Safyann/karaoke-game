import { useCallback } from 'react';
import { maxRoomPlayers } from '../../../../shared/game/teams';
import { usesLivePerformer } from '../../../../shared/game/question-kind';
import { isKaraokeQuestion } from '../../../../shared/game/karaoke-gaps';
import {
  advanceRound,
  chooseTeamCount,
  chooseTheme,
  closeRoom,
  controlRoundAudio,
  sendKaraokeTranscript,
  finishRoundOrGame,
  judgeAnswer,
  readHostRoom,
  removePlayer,
  restartKaraoke,
  scorePerformance,
  reviewBlitz,
  useRoomSync,
} from '../../../entities/room';
import type { HostRoom, HostSettings } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import { HostVoiceRound } from '../../../widgets/voice-round';
import { RoomRoster } from '../../../widgets/room-roster';
import styles from './HostPage.module.css';
import { Invite } from './Invite';
import { ThemePicker } from './ThemePicker';

export function Lobby({
  initialRoom,
  settings,
  onClosed,
}: {
  initialRoom: HostRoom;
  settings: HostSettings;
  onClosed: () => void;
}) {
  const { code } = initialRoom;
  const read = useCallback(
    (signal: AbortSignal) => readHostRoom(code, signal),
    [code],
  );
  const { snapshot, connectionError, actionError, busy, mutate } = useRoomSync(
    initialRoom,
    read,
  );
  const room = snapshot ?? initialRoom;
  const { phase, roundNumber, roundCount } = room.round;
  const canFinishGame = phase !== 'waiting' && phase !== 'finished';
  const canFinishRound =
    canFinishGame &&
    phase !== 'round-ended' &&
    (roundNumber ?? 1) < (roundCount ?? 1);
  const advance = () => {
    void mutate(() => advanceRound(code, room.round));
  };
  const selectTheme = (id: string) => {
    void mutate(() => chooseTheme(code, id));
  };
  const finish = (scope: 'round' | 'game') => {
    const message =
      scope === 'round'
        ? 'Завершить раунд? Оставшиеся задания будут пропущены, начисленные баллы сохранятся.'
        : 'Завершить игру и показать итоги с уже начисленными баллами?';
    if (window.confirm(message)) {
      void mutate(() => finishRoundOrGame(code, room.round, scope));
    }
  };
  const close = () => {
    if (!window.confirm('Закрыть комнату? Игроки выйдут, счёт пропадёт.')) {
      return;
    }
    void mutate(async () => {
      await closeRoom(code);
      onClosed();
      return room;
    });
  };
  const remove = (number: number, name: string) => {
    if (window.confirm(`Удалить игрока «${name}»?`)) {
      void mutate(() => removePlayer(code, number));
    }
  };
  const theme = settings.themes.find(({ id }) => id === room.themeId);
  const isKaraoke = isKaraokeQuestion(room.round.kind);
  const isRelay = room.round.kind === 'karaoke-relay';
  const needsHallAudience =
    room.round.hallNeedsAudience && room.players.length < 2;
  const needsAuctionEntrants =
    room.round.kind === 'seconds-auction' &&
    (room.teamCount === 1 || room.players.length < 2);
  const needsRelaySingers =
    isRelay && room.players.length < 2 * Math.max(1, room.teamCount);
  const needsSecondPlayer =
    (usesLivePerformer(room.round.kind) ||
      room.round.kind === 'sing-emotion' ||
      room.round.kind === 'creative-line') &&
    room.players.length < 2;
  const picker = (
    <ThemePicker
      themes={settings.themes}
      value={room.themeId}
      disabled={busy}
      onSelect={selectTheme}
    />
  );
  return (
    <div className={styles.lobby}>
      {room.round.phase === 'waiting' ? (
        <>
          <div className={styles.intro}>
            <h1>Игровая комната</h1>
            {picker}
            <label className={styles.network}>
              Количество команд
              <select
                value={room.teamCount}
                disabled={busy}
                onChange={(event) => {
                  const teamCount = Number(event.currentTarget.value);
                  void mutate(() => chooseTeamCount(code, teamCount));
                }}
              >
                <option value={0}>Каждый за себя</option>
                {Array.from({ length: maxRoomPlayers }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
            {needsHallAudience && (
              <p>Для опроса зала нужны хотя бы два игрока.</p>
            )}
            {needsAuctionEntrants && (
              <p>
                Для аукциона нужны две команды или хотя бы два игрока в личном
                зачёте.
              </p>
            )}
            {needsRelaySingers && (
              <p>
                {room.teamCount
                  ? 'Для эстафеты в каждой команде нужны хотя бы два игрока.'
                  : 'Для эстафеты нужны хотя бы два игрока.'}
              </p>
            )}
            {needsSecondPlayer && (
              <p>
                {room.round.kind === 'hum-song'
                  ? 'Для раунда «Напой без слов» нужны хотя бы два игрока.'
                  : room.round.kind === 'sing-emotion'
                    ? 'Для раунда «Спой с эмоцией» нужны исполнитель и хотя бы один зритель.'
                    : room.round.kind === 'creative-line'
                      ? 'Для этого раунда нужны хотя бы два автора.'
                      : 'Для пантомимы нужны хотя бы два игрока.'}
              </p>
            )}
            {!isKaraoke &&
              room.players.length === 0 &&
              !needsRelaySingers &&
              !needsAuctionEntrants &&
              !needsHallAudience &&
              !needsSecondPlayer && (
                <p>
                  Ждём игроков. Телефоны и компьютер должны быть в одной
                  Wi-Fi-сети.
                </p>
              )}
            <Button
              onClick={advance}
              disabled={
                busy ||
                needsSecondPlayer ||
                needsRelaySingers ||
                needsAuctionEntrants ||
                needsHallAudience ||
                room.players.length <
                  (isKaraoke ? room.teamCount : Math.max(1, room.teamCount))
              }
            >
              Начать раунд
            </Button>
          </div>
          <Invite code={code} settings={settings} />
        </>
      ) : (
        <div className={styles.stage}>
          <HostVoiceRound
            round={room.round}
            audioUrl={room.audioUrl}
            audioStartSeconds={room.audioStartSeconds}
            audioEndSeconds={room.audioEndSeconds}
            themeTitle={theme?.title}
            busy={busy}
            onAdvance={advance}
            onBlitzReview={(responseId, accepted) =>
              void mutate(() =>
                reviewBlitz(code, room.round, responseId, accepted),
              )
            }
            onScorePerformance={(awarded) =>
              void mutate(() => scorePerformance(code, room.round, awarded))
            }
            onJudge={(number, counted) =>
              void mutate(() => judgeAnswer(code, room.round, number, counted))
            }
            onPlayback={(step) =>
              void mutate(() =>
                controlRoundAudio(code, room.round, 'play-audio', step),
              )
            }
            onKaraokeTranscript={async (text, attempt) => {
              await sendKaraokeTranscript(code, room.round, attempt, text);
            }}
            onRestartKaraoke={(attempt) =>
              void mutate(() => restartKaraoke(code, room.round, attempt))
            }
            onSkipAudio={() =>
              void mutate(() =>
                controlRoundAudio(
                  code,
                  room.round,
                  'skip-audio',
                  room.round.bingo?.draw ??
                    room.round.auction?.current?.attempt,
                ),
              )
            }
          />
        </div>
      )}
      {(room.round.phase === 'waiting' ||
        (room.round.phase === 'finished' &&
          (!room.round.karaokeGaps || room.round.total > 1)) ||
        room.round.phase === 'round-ended' ||
        (room.round.phase === 'revealed' &&
          !room.round.karaokeGaps &&
          room.round.roundEnd &&
          !room.round.blitz?.pending)) && (
        <div className={styles.stage}>
          <RoomRoster
            players={room.players}
            phase={room.round.phase}
            roundEnd={room.round.roundEnd}
            busy={busy}
            onRemove={remove}
          />
        </div>
      )}
      {room.round.phase === 'finished' && (
        <div className={styles.intro}>
          {picker}
          <Button disabled={busy} onClick={() => selectTheme(room.themeId)}>
            Сыграть ещё раз
          </Button>
        </div>
      )}
      <div className={`${styles.stage} ${styles.roomActions}`}>
        {canFinishRound && (
          <button
            className={styles.roomAction}
            type="button"
            disabled={busy}
            onClick={() => finish('round')}
          >
            Завершить раунд
          </button>
        )}
        {canFinishGame && (
          <button
            className={styles.roomAction}
            type="button"
            disabled={busy}
            onClick={() => finish('game')}
          >
            Завершить игру
          </button>
        )}
        <button
          className={styles.roomAction}
          type="button"
          disabled={busy}
          onClick={close}
        >
          Закрыть комнату
        </button>
      </div>
      {(actionError || connectionError) && (
        <p className={styles.stage} role="status">
          {connectionError || actionError}
        </p>
      )}
    </div>
  );
}
