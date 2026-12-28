import { randomInt } from 'node:crypto';
import {
  areWordSearchNeighbors,
  maxWordSearchLength,
  wordSearchSize,
  wordSearchTitle,
} from '../../shared/game/word-search.ts';

export function createWordSearch(titles: string[]) {
  const words = new Map(titles.map((title) => [wordSearchTitle(title), title]));
  const cells = Array<string>(wordSearchSize ** 2).fill('');
  const bands = Array.from({ length: wordSearchSize / 2 }, (_, index) => index);
  const transpose = randomInt(2) === 1;
  let alphabet = '';
  for (const word of words.keys()) {
    alphabet += word;
    const letters = [...word];
    const [band] = bands.splice(randomInt(bands.length), 1);
    const reverse = randomInt(2) === 1;
    const flip = randomInt(2) === 1;
    const offset = randomInt(wordSearchSize * 2 - letters.length + 1);
    letters.forEach((letter, index) => {
      const position = index + offset;
      const secondRow = position >= wordSearchSize;
      const row = band * 2 + Number(secondRow !== flip);
      const step = position % wordSearchSize;
      const column = secondRow !== reverse ? wordSearchSize - 1 - step : step;
      const cell = transpose
        ? column * wordSearchSize + row
        : row * wordSearchSize + column;
      cells[cell] = letter;
    });
  }
  const filler = [
    ...new Set([
      ...(/\p{Script=Cyrillic}/u.test(alphabet)
        ? 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЫЭЮЯ'
        : ''),
      ...(/\p{Script=Latin}/u.test(alphabet)
        ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
        : ''),
      ...alphabet,
    ]),
  ];
  return {
    words,
    cells: cells.map((letter) => letter || filler[randomInt(filler.length)]),
  };
}

export function findWordSearchMatch(
  grid: ReturnType<typeof createWordSearch>,
  answer: string,
) {
  if (!/^\d{1,2}(?:,\d{1,2})+$/u.test(answer)) {
    return;
  }
  const cells = answer.split(',').map(Number);
  if (
    cells.length > maxWordSearchLength ||
    new Set(cells).size !== cells.length ||
    cells.some(
      (cell, index) =>
        cell >= grid.cells.length ||
        (index > 0 && !areWordSearchNeighbors(cells[index - 1], cell)),
    )
  ) {
    return;
  }
  const word = cells.map((cell) => grid.cells[cell]).join('');
  const title = grid.words.get(word);
  if (title) {
    return { title, cells };
  }
}
