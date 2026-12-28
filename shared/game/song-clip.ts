export interface SongClip {
  songId: string;
  audioAssetId: string;
  startSeconds: number;
  endSeconds: number;
}

export type SingFreezeStage = 'sing' | 'silent' | 'resume';

export function singFreezeStage(
  elapsed: number,
  duration: number,
): SingFreezeStage {
  if (elapsed < duration / 3) {
    return 'sing';
  }
  if (elapsed < (duration * 2) / 3) {
    return 'silent';
  }
  return 'resume';
}

export const maxSongTitleLength = 120;
export const maxSongPairAnswerLength = maxSongTitleLength * 2 + 1;

export function songClipLabel(index: number) {
  return `Фрагмент ${index + 1}`;
}
