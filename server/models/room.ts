import { randomInt } from 'node:crypto';
import { isAudioQuestion } from './game-themes.ts';
import type { GameTheme } from './game-themes.ts';
import { createVoiceRound } from '../services/voice-round.ts';
import type { Player } from '../services/voice-round.ts';
import { teamForPosition } from '../../shared/game/teams.ts';

export interface Room {
  code: string;
  players: Map<string, Player>;
  theme: GameTheme;
  teamCount: number;
  round: ReturnType<typeof createVoiceRound>;
}

export function createRoomState() {
  let room: Room | undefined;
  return {
    current: () => room,
    open(theme: GameTheme) {
      if (room) {
        return room;
      }
      const players = new Map<string, Player>();
      room = {
        code: String(randomInt(100000, 1000000)),
        players,
        theme,
        teamCount: 0,
        round: createVoiceRound(
          players,
          theme.questions,
          Date.now,
          theme.durationSeconds,
        ),
      };
      return room;
    },
    close() {
      room = undefined;
    },
    refreshTheme(theme: GameTheme) {
      if (
        room?.theme.id === theme.id &&
        room.round.view().phase === 'waiting'
      ) {
        setRoomTheme(room, theme);
      }
    },
  };
}

export type RoomState = ReturnType<typeof createRoomState>;

export function roomView(room: Room) {
  const round = room.round.view();
  const question = room.theme.questions[round.question - 1];
  const revealChorus =
    round.phase === 'revealed' && question?.kind === 'finish-chorus';
  const clip = question?.clips?.[round.clipIndex ?? 0];
  const songId = clip?.songId ?? question?.songId;
  const assetId = clip?.audioAssetId ?? question?.audioAssetId;
  const audioUrl =
    (round.phase === 'audio-ready' ||
      (round.phase === 'answering' &&
        !round.auction &&
        !round.bingo &&
        !round.wager) ||
      revealChorus) &&
    isAudioQuestion(question?.kind) &&
    songId &&
    assetId
      ? `/api/library/${songId}/${assetId}`
      : undefined;
  return {
    code: room.code,
    players: [...room.players.values()],
    teamCount: room.teamCount,
    round,
    audioUrl,
    audioStartSeconds: audioUrl
      ? revealChorus
        ? question?.audioEndSeconds
        : (clip?.startSeconds ?? question?.audioStartSeconds)
      : undefined,
    audioEndSeconds: audioUrl
      ? (round.auction?.current?.seconds ??
        (revealChorus
          ? question?.audioContinuationEndSeconds
          : (clip?.endSeconds ?? question?.audioEndSeconds)))
      : undefined,
    themeId: room.theme.id,
  };
}

export function playerView(room: Room, playerId: string, player: Player) {
  const round = room.round.view(playerId);
  return {
    player,
    round,
    // Ключ карты — X-Player-Id, то есть доступ игрока: в снимки он не попадает.
    players: [...room.players.values()],
    themeTitle: room.theme.title,
  };
}

// До старта номера и команды распределяются заново. Во время игры счёт ушедшего
// переходит напарнику: счёт команды — сумма счетов её игроков.
export function removePlayer(room: Room, number: number) {
  const entry = [...room.players].find(
    ([, player]) => player.number === number,
  );
  if (!entry) {
    return 'Игрок уже вышел из комнаты.';
  }
  const [id, player] = entry;
  const { phase } = room.round.view();
  if (phase === 'waiting') {
    room.players.delete(id);
    [...room.players.values()].forEach((left, index) => {
      left.number = index + 1;
    });
    setRoomTeamCount(room, room.teamCount);
    return;
  }
  if (phase === 'audio-ready' || phase === 'answering') {
    return 'Удалите игрока, когда задание закончится.';
  }
  if (player.team) {
    const teammate = [...room.players.values()].find(
      (other) => other !== player && other.team === player.team,
    );
    if (!teammate) {
      return 'Это последний игрок команды.';
    }
    teammate.score += player.score;
  }
  room.players.delete(id);
}

export function setRoomTheme(room: Room, theme: GameTheme) {
  room.theme = theme;
  for (const player of room.players.values()) {
    player.score = 0;
  }
  room.round = createVoiceRound(
    room.players,
    theme.questions,
    Date.now,
    theme.durationSeconds,
    room.teamCount,
  );
}

export function setRoomTeamCount(room: Room, teamCount: number) {
  room.teamCount = teamCount;
  for (const player of room.players.values()) {
    if (teamCount) {
      player.team = teamForPosition(player.number, teamCount);
    } else {
      delete player.team;
    }
  }
  setRoomTheme(room, room.theme);
}
