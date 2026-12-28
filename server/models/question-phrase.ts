import { splitWordParts } from '../../shared/game/word-parts.ts';
import type { GameQuestion } from './game-themes.ts';

export function phraseBounds(text: string, offset: number) {
  const phrases = [...text.matchAll(/[^\r\n,;:.!?]+(?:[,;:.!?]+[»”"]*)?/gu)];
  for (const [index, match] of phrases.entries()) {
    const start = match.index;
    const end = start + match[0].length;
    if (offset >= start && offset < end) {
      const next = phrases[index + 1];
      // Одиночный элемент перечисления оставляем вместе с продолжением.
      if (
        next?.index === end &&
        match[0].endsWith(',') &&
        splitWordParts(match[0]).filter(
          ({ wordIndex }) => wordIndex !== undefined,
        ).length <= 1
      ) {
        return { start, end: end + next[0].length };
      }
      return { start, end };
    }
  }
  return { start: 0, end: text.length };
}

export function wordQuestionPrompt({
  line,
  kind = 'missing-word',
  wrongWordIndex,
}: GameQuestion) {
  if (kind === 'missing-word' || kind === 'sing-missing-word') {
    const offset = line.indexOf('___');
    if (offset !== -1) {
      const { start, end } = phraseBounds(line, offset);
      return { line: line.slice(start, end).trim(), wrongWordIndex };
    }
  }
  if (kind === 'word-substitution' && wrongWordIndex !== undefined) {
    let offset = 0;
    for (const part of splitWordParts(line)) {
      if (part.wordIndex === wrongWordIndex) {
        const { start, end } = phraseBounds(line, offset);
        const wordsBeforeTarget = splitWordParts(line.slice(start, offset));
        return {
          line: line.slice(start, end).trim(),
          wrongWordIndex: wordsBeforeTarget.filter(
            ({ wordIndex }) => wordIndex !== undefined,
          ).length,
        };
      }
      offset += part.text.length;
    }
  }
  return { line, wrongWordIndex };
}
