import { randomInt } from 'node:crypto';
import { isAudioQuestion } from './game-themes.ts';
import type { GameTheme } from './game-themes.ts';
import { createVoiceRound } from '../services/voice-round.ts';
import type { Player } from '../services/voice-round.ts';

export interface Room {
  code: string;
  players: Map<string, Player>;
  theme: GameTheme;
  round: ReturnType<typeof createVoiceRound>;
}

export function createRoomState() {
  let room: Room | undefined;
  return {
    current: () => room,
    open(theme: GameTheme) {
      if (room) return room;
      const players = new Map<string, Player>();
      room = {
        code: String(randomInt(100000, 1000000)),
        players,
        theme,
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
  const audioUrl =
    (round.phase === 'audio-ready' || round.phase === 'answering') &&
    isAudioQuestion(question?.kind) &&
    question?.songId &&
    question.audioAssetId
      ? `/api/library/${question.songId}/${question.audioAssetId}`
      : undefined;
  return {
    code: room.code,
    players: [...room.players.values()],
    round,
    audioUrl,
    themeId: room.theme.id,
  };
}

export function playerView(room: Room, playerId: string, player: Player) {
  const round = room.round.view(playerId);
  return {
    player,
    round,
    players: [...room.players.values()],
    themeTitle: room.theme.title,
  };
}

export function setRoomTheme(room: Room, theme: GameTheme) {
  room.theme = theme;
  for (const player of room.players.values()) player.score = 0;
  room.round = createVoiceRound(
    room.players,
    theme.questions,
    Date.now,
    theme.durationSeconds,
  );
}
