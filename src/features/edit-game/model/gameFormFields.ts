import type { SongSection } from '../../../../shared/game/song-section';
import type { GameDraft, QuestionKind } from '../../../entities/game';
import type { SongClip } from '../../../../shared/game/song-clip';
import type { TimelineSource } from '../../../../shared/game/song-timeline';

export interface QuestionFields {
  id: string;
  kind?: QuestionKind;
  line: string;
  answer: string;
  alternatives: string;
  choices: string;
  imageId?: string;
  imageFile?: File;
  songId: string;
  songIds?: readonly string[];
  hallVoteCounts?: readonly (number | null)[];
  explanation?: string;
  audioAssetId?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  audioContinuationEndSeconds?: number;
  releaseYear?: number;
  timeline?: readonly TimelineSource[];
  clips?: readonly SongClip[];
  hint: string;
  finalHint: string;
  wrongWordIndex?: number;
  songSection?: SongSection;
  karaokeSource?: string;
}

export function blankQuestion(): QuestionFields {
  return {
    id: crypto.randomUUID(),
    line: '',
    answer: '',
    alternatives: '',
    choices: '',
    songId: '',
    hint: '',
    finalHint: '',
  };
}

export interface GameFormFields {
  title: string;
  category: string;
  duration: string;
  questions: QuestionFields[];
}

export function createGameFormFields(draft?: GameDraft): GameFormFields {
  return {
    title: draft?.title ?? '',
    category: draft?.category ?? 'Праздники',
    duration: String(draft?.durationSeconds ?? 30),
    questions: draft?.questions.map((question) => ({
      ...blankQuestion(),
      ...question,
      kind: question.kind ?? 'missing-word',
      hint: question.hint ?? '',
      finalHint: question.finalHint ?? '',
      songId: question.songId ?? '',
      alternatives: question.alternatives?.join('\n') ?? '',
      choices:
        question.choices
          ?.filter(
            (choice) =>
              question.kind !== 'odd-line' || choice !== question.answer,
          )
          .join('\n') ?? '',
    })) ?? [blankQuestion()],
  };
}
