import type { HallStage } from '../../../../shared/game/hall-answer';
import { request, RequestError } from '../../../shared/api/request';
import type {
  HostRoom,
  HostSettings,
  Player,
  PlayerRoom,
  PlayerSession,
  Round,
} from '../model/types';

function syncClock<T extends HostRoom | PlayerRoom>(snapshot: T): T {
  const { round } = snapshot;
  if (round.phase !== 'answering') {
    return snapshot;
  }
  return {
    ...snapshot,
    round: {
      ...round,
      localDeadline: Date.now() + round.deadline - round.serverTime,
    },
  };
}

export async function loadHost(signal: AbortSignal) {
  const settings = await request<HostSettings>('/api/host', { signal });
  return { ...settings, room: settings.room && syncClock(settings.room) };
}

export async function createRoom(presetId?: string) {
  return syncClock(
    await request<HostRoom>('/api/host', { body: { presetId } }),
  );
}

export async function readHostRoom(code: string, signal: AbortSignal) {
  try {
    return syncClock(
      await request<HostRoom>(`/api/rooms/${code}?view=host`, { signal }),
    );
  } catch (error) {
    if (
      !signal.aborted &&
      error instanceof RequestError &&
      error.status === 401
    ) {
      window.location.replace('/');
    }
    throw error;
  }
}

export async function advanceRound(
  code: string,
  { id, phase, question }: Round,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/advance`, {
      body: { roundId: id, phase, question },
    }),
  );
}

export async function controlRoundAudio(
  code: string,
  round: Round,
  action: 'play-audio' | 'skip-audio',
  step?: number,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/${action}`, {
      body: { roundId: round.id, question: round.question, step },
    }),
  );
}

export async function sendKaraokeTranscript(
  code: string,
  round: Round,
  attempt: number,
  transcript: string,
) {
  return request<{ accepted: boolean }>(
    `/api/rooms/${code}/karaoke-transcript`,
    {
      body: {
        roundId: round.id,
        question: round.question,
        attempt,
        transcript,
      },
    },
  );
}

export async function restartKaraoke(
  code: string,
  round: Round,
  attempt: number,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/play-audio`, {
      body: {
        roundId: round.id,
        question: round.question,
        restartAttempt: attempt,
      },
    }),
  );
}

export async function finishRoundOrGame(
  code: string,
  { id, question }: Round,
  scope: 'round' | 'game',
) {
  return request<HostRoom>(`/api/rooms/${code}/finish`, {
    body: { roundId: id, question, scope },
  });
}

export async function reviewBlitz(
  code: string,
  round: Round,
  responseId: number,
  accepted: boolean,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/review-blitz`, {
      body: {
        roundId: round.id,
        question: round.question,
        responseId,
        accepted,
      },
    }),
  );
}

// Ведущий засчитывает или отклоняет ответ: «Засчитать» даёт полный балл задания,
// «Отклонить» — ноль.
export async function judgeAnswer(
  code: string,
  round: Round,
  answerFor: number,
  counted: boolean,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/judge`, {
      body: { roundId: round.id, question: round.question, answerFor, counted },
    }),
  );
}

export async function scorePerformance(
  code: string,
  round: Round,
  awarded: boolean,
) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/score-performance`, {
      body: { roundId: round.id, question: round.question, awarded },
    }),
  );
}

export async function removePlayer(code: string, number: number) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/remove-player`, {
      body: { number },
    }),
  );
}

export async function closeRoom(code: string) {
  await request(`/api/rooms/${code}/close`, { body: {} });
}

export async function chooseTheme(code: string, themeId: string) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/theme`, { body: { themeId } }),
  );
}

export async function chooseTeamCount(code: string, teamCount: number) {
  return syncClock(
    await request<HostRoom>(`/api/rooms/${code}/mode`, { body: { teamCount } }),
  );
}

export async function joinRoom(code: string, name: string) {
  const key = `karaoke-player:${code}`;
  const playerId =
    sessionStorage.getItem(key) ??
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
  sessionStorage.setItem(key, playerId);
  const { player } = await request<{ player: Player }>(
    `/api/rooms/${code}/join`,
    {
      body: { name, playerId },
    },
  );
  const session: PlayerSession = { code, name: player.name, playerId };
  sessionStorage.setItem('karaoke-session', JSON.stringify(session));
  return session;
}

export function restoreSession(invitedCode: string): PlayerSession | null {
  try {
    const session = JSON.parse(
      sessionStorage.getItem('karaoke-session') ?? 'null',
    ) as PlayerSession | null;
    if (session) {
      return !invitedCode || session.code === invitedCode ? session : null;
    }
    const previous = JSON.parse(
      sessionStorage.getItem('karaoke-last-join') ?? 'null',
    ) as {
      roomCode: string;
      name: string;
    } | null;
    if (!previous || (invitedCode && invitedCode !== previous.roomCode)) {
      return null;
    }
    const playerId = sessionStorage.getItem(
      `karaoke-player:${previous.roomCode}`,
    );
    return playerId
      ? { code: previous.roomCode, name: previous.name, playerId }
      : null;
  } catch {
    return null;
  }
}

export async function readPlayerRoom(
  { code, playerId }: PlayerSession,
  signal: AbortSignal,
) {
  return syncClock(
    await request<PlayerRoom>(`/api/rooms/${code}`, { playerId, signal }),
  );
}

export async function submitAnswer(
  { code, playerId }: PlayerSession,
  round: Round,
  answer:
    | string
    | { lineVote: number }
    | { bidSeconds: number }
    | { bingoCell: number; bingoDraw: number }
    | { hallChoice: number; hallStage: HallStage }
    | { finalStake: number },
  selectedWord?: number,
) {
  return syncClock(
    await request<PlayerRoom>(`/api/rooms/${code}/answer`, {
      playerId,
      body: {
        roundId: round.id,
        question: round.question,
        ...(typeof answer === 'string'
          ? {
              answer,
              selectedWord,
              auctionAttempt: round.auction?.current?.attempt,
            }
          : answer),
      },
    }),
  );
}

export async function sendVolumeLevel(
  { code, playerId }: PlayerSession,
  roundId: string,
  question: number,
  level: number,
) {
  await request<{ accepted: boolean }>(`/api/rooms/${code}/volume`, {
    playerId,
    body: { roundId, question, level },
  });
}
