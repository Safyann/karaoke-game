export const wordSearchSize = 10;
export const minWordSearchSongs = 2;
export const maxWordSearchSongs = 5;
export const maxWordSearchLength = 18;

export interface WordSearchMatch {
  title: string;
  cells: number[];
}

export interface WordSearchProgress {
  cells: readonly string[];
  total: number;
  found: readonly WordSearchMatch[];
}

export function wordSearchTitle(title: string) {
  return title
    .normalize('NFC')
    .toLocaleUpperCase('ru')
    .replaceAll('Ё', 'Е')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function areWordSearchNeighbors(first: number, second: number) {
  return (
    Math.abs(
      Math.floor(first / wordSearchSize) - Math.floor(second / wordSearchSize),
    ) +
      Math.abs((first % wordSearchSize) - (second % wordSearchSize)) ===
    1
  );
}
