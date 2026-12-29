import type { FinalWagerView } from '../../../../shared/game/final-wager';
import type { KaraokeGapsView } from '../../../../shared/game/karaoke-gaps';
import type { HallAnswerView } from '../../../../shared/game/hall-answer';
import type { TopicBlitzView } from '../../../../shared/game/topic-blitz';
import type { MusicBingoView } from '../../../../shared/game/music-bingo';
import type { SecondsAuctionView } from '../../../../shared/game/seconds-auction';
import type { CreativeLineView } from '../../../../shared/game/creative-line';
import type { QuestionKind } from '../../../../shared/game/question-kind';
import type { SingFreezeStage } from '../../../../shared/game/song-clip';
import type { SongSection } from '../../../../shared/game/song-section';
import type { WordSearchProgress } from '../../../../shared/game/word-search';
import type {
  ArtistMatchBoard,
  ArtistPair,
} from '../../../../shared/game/artist-match';
import type { TimelineEntry } from '../../../../shared/game/song-timeline';

export interface Player {
  number: number;
  name: string;
  score: number;
  team?: number;
}

interface BaseRound {
  id: string;
  question: number;
  total: number;
  kind?: QuestionKind;
  introStep?: number;
  clipIndex?: number;
  roundNumber?: number;
  roundCount?: number;
  roundQuestion?: number;
  roundQuestionCount?: number;
  roundEnd?: boolean;
  songSection?: SongSection;
  activeTeam?: number;
  volumeDurationMs?: number;
  creativeLine?: CreativeLineView;
  auction?: SecondsAuctionView;
  bingo?: MusicBingoView;
  blitz?: TopicBlitzView;
  hall?: HallAnswerView;
  wager?: FinalWagerView;
  karaokeGaps?: KaraokeGapsView;
  hallNeedsAudience?: true;
  emotion?: {
    singer: string;
    isSinger: boolean;
    song: string;
    artist?: string;
    votes?: { positive: number; negative: number };
  };
  freeze?: {
    singer: string;
    isSinger: boolean;
    stage: SingFreezeStage;
    awarded?: boolean;
    song: string;
    artist?: string;
  };
  relay?: {
    singers: [string, string];
    active: 0 | 1;
    handoffAt?: number;
    yourTurn?: 0 | 1;
    awarded?: boolean;
    song: string;
    artist?: string;
  };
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
  finalHint?: string;
  imageId?: string;
  wordSearch?: WordSearchProgress;
  performerName?: string;
  isPerformer?: true;
  hasHint?: boolean;
  choices?: readonly string[];
  songGroup?: readonly ArtistPair[];
  volumeHeldMs?: number;
}

export type Round =
  | (BaseRound & { phase: 'waiting' | 'round-ended' | 'finished' })
  | (BaseRound & { phase: 'audio-ready'; line: string })
  | (ActiveQuestion & {
      phase: 'answering';
      localDeadline: number;
      songToAct?: string;
      artistToAct?: string;
      artistMatch?: ArtistMatchBoard;
    })
  | (ActiveQuestion & {
      phase: 'revealed';
      answer: string;
      alternatives: string[];
      correct?: boolean;
      points?: number;
      /** Ответы для ручной оценки: только в снимке ведущего. */
      answers?: readonly {
        number: number;
        name: string;
        text: string;
        points: number;
        maxPoints: number;
        judged?: boolean;
      }[];
      /** Решение уже принято: true — засчитано, false — отклонено. */
      judged?: boolean;
      wrongWordIndex?: number;
      wordFound?: boolean;
      replacementCorrect?: boolean;
      recordingArtists?: readonly [string, string];
      songTitle?: string;
      releaseYear?: number;
      explanation?: string;
      songArtist?: string;
      timeline?: readonly TimelineEntry[];
      artistPairs?: readonly ArtistPair[];
    });

export interface HostRoom {
  code: string;
  players: Player[];
  round: Round;
  themeId: string;
  teamCount: number;
  audioUrl?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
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
  publicOrigin?: string;
  port: number;
  protocol: 'http' | 'https';
  themes: GameTheme[];
  presets?: {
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
