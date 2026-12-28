import type { ArtistPair } from './artist-match.ts';

export const hallOptionsSize = 3;
export type HallStage = 'survey' | 'guess';

export interface HallAnswerView {
  stage: HallStage | 'result';
  songs: readonly ArtistPair[];
  responses: number;
  participants: number;
  canChoose?: true;
  ownChoice?: number;
  results?: { votes: readonly number[]; leaders: readonly number[] };
}
