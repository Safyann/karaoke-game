import type { ArtistPair } from './artist-match.ts';

export const maxBlitzExamples = 3;

export interface BlitzEntry {
  id: number;
  title: string;
  entrant: string;
  status: 'pending' | 'accepted' | 'rejected';
}

export interface TopicBlitzView {
  total: number;
  pending: number;
  entries: readonly BlitzEntry[];
  examples?: readonly ArtistPair[];
}
