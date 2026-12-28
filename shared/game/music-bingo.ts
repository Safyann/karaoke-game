import type { ArtistPair } from './artist-match.ts';

export const bingoCardSize = 9;

const lines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export function completedBingoLine(marked: ReadonlySet<number>) {
  return lines.find((line) => line.every((cell) => marked.has(cell)));
}

export interface MusicBingoView {
  draw: number;
  total: number;
  entrants: number;
  answered: number;
  canMark?: true;
  feedback?: 'correct' | 'wrong';
  card?: readonly (ArtistPair & { marked: boolean; winning?: true })[];
  winner?: string;
}
