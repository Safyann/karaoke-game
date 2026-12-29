import {
  karaokeRecognitionGraceMs,
  normalizeKaraokeWord,
  parseKaraokeLines,
} from '../../shared/game/karaoke-gaps.ts';
import type {
  KaraokeGapsView,
  KaraokeQuestionKind,
} from '../../shared/game/karaoke-gaps.ts';
import { splitWordParts } from '../../shared/game/word-parts.ts';

export function createKaraokeGaps(
  kind: KaraokeQuestionKind,
  script: string,
  start?: number,
  end?: number,
) {
  const lines = parseKaraokeLines(script, kind);
  if (!lines || start === undefined || end === undefined) {
    return;
  }
  const targets = lines.flatMap((line, index) =>
    line.flatMap(({ at, answer }) =>
      answer === undefined
        ? []
        : [
            {
              at,
              answer: normalizeKaraokeWord(answer),
              lineEnd: lines[index + 1]?.[0].at ?? end,
            },
          ],
    ),
  );
  const hits = new Set<number>();
  const visibleLines = lines.map((line) =>
    line.map(({ at, text, gap }) => ({ at, text, gap })),
  );
  return {
    countTranscript(transcript: string, elapsedMs: number) {
      const position = start + elapsedMs / 1000;
      const words = splitWordParts(transcript)
        .filter(({ wordIndex }) => wordIndex !== undefined)
        .map(({ text }) => normalizeKaraokeWord(text));
      let wordIndex = 0;
      for (const target of targets) {
        if (
          hits.has(target.at) ||
          position < target.at - 0.3 ||
          position > target.lineEnd + karaokeRecognitionGraceMs / 1000
        ) {
          continue;
        }
        const found = words.indexOf(target.answer, wordIndex);
        if (found !== -1) {
          hits.add(target.at);
          wordIndex = found + 1;
        }
      }
    },
    view(): KaraokeGapsView {
      return {
        start,
        end,
        lines: visibleLines,
        hits: hits.size,
        total: targets.length,
      };
    },
  };
}
