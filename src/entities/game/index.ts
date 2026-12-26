import { request } from '../../shared/api/request';
import type { QuestionKind } from '../../../shared/game/question-kind';
import type { SongSection } from '../../../shared/game/song-section';

export type { QuestionKind } from '../../../shared/game/question-kind';

export interface GameQuestion {
  kind?: QuestionKind;
  line: string;
  answer: string;
  alternatives?: string[];
  choices?: readonly string[];
  hint?: string;
  wrongWordIndex?: number;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  songId?: string;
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
