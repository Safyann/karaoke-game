export type LinePart =
  { text: string; wordIndex: number } | { text: string; wordIndex?: undefined };

export function splitWordParts(line: string): LinePart[] {
  const parts: LinePart[] = [];
  let end = 0;
  let wordIndex = 0;
  for (const word of line.matchAll(/[\p{L}\p{N}]+(?:[-‑’'][\p{L}\p{N}]+)*/gu)) {
    if (word.index > end) {
      parts.push({ text: line.slice(end, word.index) });
    }
    parts.push({ text: word[0], wordIndex });
    wordIndex += 1;
    end = word.index + word[0].length;
  }
  if (end < line.length) {
    parts.push({ text: line.slice(end) });
  }
  return parts;
}

export function wordAt(line: string, wordIndex: number | undefined) {
  if (wordIndex === undefined) {
    return undefined;
  }
  return splitWordParts(line).find((part) => part.wordIndex === wordIndex)
    ?.text;
}
