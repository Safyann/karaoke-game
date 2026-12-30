export const maxKaraokeScriptLength = 12_000;
export const karaokeRecognitionGraceMs = 3_000;

export const karaokeQuestionTitles = {
  'karaoke-gaps': 'Пропуски',
  'karaoke-substitution': 'Замена слов',
};

export type KaraokeQuestionKind = keyof typeof karaokeQuestionTitles;

export function isKaraokeQuestion(kind: unknown): kind is KaraokeQuestionKind {
  return kind === 'karaoke-gaps' || kind === 'karaoke-substitution';
}

export interface KaraokeWord {
  at: number;
  text: string;
  gap: boolean;
  result?: { word: string; correct: boolean };
}

interface KaraokeCue extends KaraokeWord {
  answer?: string;
  originalText: string;
}

export interface KaraokeGapsView {
  start: number;
  end: number;
  lines: KaraokeWord[][];
  hits: number;
  total: number;
  attempt: number;
}

export function normalizeKaraokeWord(word: string) {
  return word.toLocaleLowerCase('ru').replaceAll('ё', 'е');
}

const wordPattern = String.raw`[\p{L}\p{N}]+(?:[-‑’'][\p{L}\p{N}]+)*`;
const tokenPattern = new RegExp(
  String.raw`^\[(\d+(?:[.,]\d+)?)\](\*?)(${wordPattern})(?:=(${wordPattern}))?([.,!?;:…]?)$`,
  'u',
);

export function parseKaraokeLines(script: string, kind: KaraokeQuestionKind) {
  if (script.length > maxKaraokeScriptLength) {
    return null;
  }
  const lines: KaraokeCue[][] = [];
  let previousTime = -1;
  for (const rawLine of script.trim().split(/\r?\n/u)) {
    if (!rawLine.trim()) {
      continue;
    }
    const words: KaraokeCue[] = [];
    for (const token of rawLine.trim().split(/\s+/u)) {
      const match = tokenPattern.exec(token);
      if (!match) {
        return null;
      }
      const [, time, marker, word, replacement, punctuation] = match;
      const at = Number(time.replace(',', '.'));
      const gap = marker === '*';
      if (
        !Number.isFinite(at) ||
        at <= previousTime ||
        (kind === 'karaoke-gaps' && replacement !== undefined) ||
        (kind === 'karaoke-substitution' && gap) ||
        (replacement !== undefined &&
          normalizeKaraokeWord(word) === normalizeKaraokeWord(replacement))
      ) {
        return null;
      }
      previousTime = at;
      words.push({
        at,
        text: gap ? '___' : word + punctuation,
        gap,
        answer: gap ? word : replacement,
        originalText: (replacement ?? word) + punctuation,
      });
    }
    lines.push(words);
  }
  return lines.some((line) => line.some(({ answer }) => answer !== undefined))
    ? lines
    : null;
}
