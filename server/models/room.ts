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
    // С id игрока: клиенту он нужен, чтобы сопоставить `round.answerFor` с именем автора ответа.
    players: [...room.players].map(([id, player]) => ({ ...player, id })),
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
    // Тот же формат, что и в снимке ведущего: id игрока нужен, чтобы связать ответ с именем.
    players: [...room.players].map(([id, player]) => ({ ...player, id })),
    themeTitle: room.theme.title,
  };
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
