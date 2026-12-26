import type { QuestionKind } from '../../../../shared/game/question-kind';

export interface Player {
  number: number;
  name: string;
  score: number;
}

interface BaseRound {
  id: string;
  question: number;
  total: number;
  kind?: QuestionKind;
  introStep?: number;
  roundNumber?: number;
  roundCount?: number;
  roundQuestion?: number;
  roundQuestionCount?: number;
  roundEnd?: boolean;
}

interface ActiveQuestion extends BaseRound {
  line: string;
  deadline: number;
  serverTime: number;
  eligible: boolean;
  submitted: boolean;
  answeredCount: number;
  participantCount: number;
  hint?: string;
  hasHint?: boolean;
}

export type Round =
  | (BaseRound & { phase: 'waiting' | 'finished' })
  | (BaseRound & { phase: 'audio-ready'; line: string })
  | (ActiveQuestion & { phase: 'answering'; localDeadline: number })
  | (ActiveQuestion & {
      phase: 'revealed';
      answer: string;
      alternatives: string[];
      correct?: boolean;
      points?: number;
      wrongWordIndex?: number;
      wordFound?: boolean;
      replacementCorrect?: boolean;
    });

export interface HostRoom {
  code: string;
  players: Player[];
  round: Round;
  themeId: string;
  audioUrl?: string;
}

export interface GameTheme {
  id: string;
  title: string;
  category: string;
}

export interface HostSettings {
  room: HostRoom | null;
  networkAddresses: { name: string; address: string }[];
  preferredAddress?: string;
  port: number;
  protocol: 'http' | 'https';
  themes: GameTheme[];
  presets?: {
    level?: string;
    roundCount?: number;
    hasAudio?: boolean;
    id: string;
    title: string;
    questionCount: number;
    durationSeconds: number;
  }[];
}

export interface PlayerSession {
  code: string;
  name: string;
  playerId: string;
}

export interface PlayerRoom {
  player: Player;
  round: Round;
  players?: Player[];
  themeTitle: string;
}
