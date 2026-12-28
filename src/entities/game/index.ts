import { request } from '../../shared/api/request';
import type { QuestionKind } from '../../../shared/game/question-kind';
import type { SongSection } from '../../../shared/game/song-section';
import type { SongClip } from '../../../shared/game/song-clip';
import type { TimelineSource } from '../../../shared/game/song-timeline';

export type { QuestionKind } from '../../../shared/game/question-kind';

export interface GameQuestion {
  kind?: QuestionKind;
  line: string;
  answer: string;
  alternatives?: string[];
  choices?: readonly string[];
  imageId?: string;
  hint?: string;
  finalHint?: string;
  wrongWordIndex?: number;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  releaseYear?: number;
  timeline?: readonly TimelineSource[];
  clips?: readonly SongClip[];
  songId?: string;
  songIds?: readonly string[];
  hallVoteCounts?: readonly (number | null)[];
  explanation?: string;
  songSection?: SongSection;
}

export interface GameDraft {
  title: string;
  category: string;
  durationSeconds: number;
  questions: GameQuestion[];
}

export interface GamePreset extends GameDraft {
  id: string;
}

export interface SavedGame extends GamePreset {
  revision: number;
}

interface GameCatalog {
  custom: SavedGame[];
  presets: GamePreset[];
}

export const loadGameCatalog = (signal: AbortSignal) =>
  request<GameCatalog>('/api/games', { signal });

export function saveGame(draft: GameDraft, edited?: SavedGame) {
  return edited
    ? request<SavedGame>(`/api/games/${edited.id}`, {
        method: 'PUT',
        body: { ...draft, revision: edited.revision },
      })
    : request<SavedGame>('/api/games', { body: draft });
}

export function uploadGameImage(file: File) {
  return request<{ id: string }>('/api/game-images', { body: file });
}

export function gameImageUrl(id: string) {
  return `/api/game-images/${encodeURIComponent(id)}`;
}
