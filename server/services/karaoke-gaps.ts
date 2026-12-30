import {
  normalizeKaraokeWord,
  parseKaraokeLines,
} from '../../shared/game/karaoke-gaps.ts';
import type {
  KaraokeGapsView,
  KaraokeQuestionKind,
} from '../../shared/game/karaoke-gaps.ts';
import { splitWordParts } from '../../shared/game/word-parts.ts';

const transcriptLookbackSeconds = 8;

interface Alignment {
  score: number;
  hits: bigint;
}

function bestAlignment(first: Alignment, second: Alignment): Alignment {
  if (first.score === second.score) {
    return { score: first.score, hits: first.hits & second.hits };
  }
  return first.score > second.score ? first : second;
}

export function createKaraokeGaps(
  kind: KaraokeQuestionKind,
  script: string,
  start?: number,
  end?: number,
) {
  const parsedLines = parseKaraokeLines(script, kind);
  if (!parsedLines || start === undefined || end === undefined) {
    return;
  }
  const markedLines = parsedLines.map((line) =>
    line.some(({ answer }) => answer !== undefined),
  );
  // Keep a playable target in short or sparsely marked scripts.
  let nextTargetLine = Math.min(
    markedLines.lastIndexOf(true),
    1 + Math.floor(Math.random() * 2),
  );
  const lines = parsedLines.map((line, index) => {
    if (index >= nextTargetLine && markedLines[index]) {
      nextTargetLine = index + 1 + Math.floor(Math.random() * 3);
      return line;
    }
    return line.map(({ at, originalText }) => ({
      at,
      text: originalText,
      gap: false,
      answer: undefined,
    }));
  });
  const cues = lines.flatMap((line, index) =>
    line.map(({ at, text, answer }) => ({
      at,
      expected: normalizeKaraokeWord(answer ?? splitWordParts(text)[0].text),
      isTarget: answer !== undefined,
      // The recognizer can finalize several sung lines in one result.
      expiresAt: (lines[index + 1]?.[0].at ?? end) + transcriptLookbackSeconds,
    })),
  );
  const total = cues.filter(({ isTarget }) => isTarget).length;
  const hits = new Set<number>();
  let attempt = 0;
  return {
    get attempt() {
      return attempt;
    },
    startAttempt() {
      attempt += 1;
    },
    reset() {
      hits.clear();
    },
    countTranscript(transcript: string, elapsedMs: number) {
      const position = start + elapsedMs / 1000;
      const words = splitWordParts(transcript)
        .filter(({ wordIndex }) => wordIndex !== undefined)
        .map(({ text }) => normalizeKaraokeWord(text));
      if (!words.length) {
        return;
      }

      const activeCues = cues.filter(
        ({ at, expiresAt }) => position >= at - 0.3 && position <= expiresAt,
      );
      // Final speech results can start or end mid-phrase. Allow a skipped
      // cue inside the fragment so an omitted word does not shift the score.
      let previous = Array.from({ length: activeCues.length + 1 }, () => ({
        score: 0,
        hits: 0n,
      }));
      for (const word of words) {
        const row = [{ score: previous[0].score - 1, hits: 0n }];
        for (const [index, cue] of activeCues.entries()) {
          const beforePair = previous[index];
          const skippedCue = row[index];
          const extraWord = previous[index + 1];
          const matches = word === cue.expected;
          const wordScore = matches ? 2 : -2;
          // Use ordinary words to place the fragment. The correct answer
          // only earns a hit after the placement has been determined.
          const pair = {
            score: beforePair.score + (cue.isTarget ? 0 : wordScore),
            hits:
              cue.isTarget && matches
                ? beforePair.hits | (1n << BigInt(index))
                : beforePair.hits,
          };
          row.push(
            bestAlignment(
              pair,
              bestAlignment(
                { score: skippedCue.score - 1, hits: skippedCue.hits },
                { score: extraWord.score - 1, hits: extraWord.hits },
              ),
            ),
          );
        }
        previous = row;
      }
      const confirmed = previous.reduce(bestAlignment).hits;
      for (const [index, cue] of activeCues.entries()) {
        if (confirmed & (1n << BigInt(index))) {
          hits.add(cue.at);
        }
      }
    },
    view(revealAnswers = false): KaraokeGapsView {
      return {
        start,
        end,
        lines: lines.map((line) =>
          line.map(({ at, text, gap, answer }) => {
            const correct = hits.has(at);
            return {
              at,
              text,
              gap,
              ...(answer !== undefined &&
                (correct || revealAnswers) && {
                  result: { word: answer, correct },
                }),
            };
          }),
        ),
        hits: hits.size,
        total,
        attempt,
      };
    },
  };
}
