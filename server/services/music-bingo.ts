import type { ArtistPair } from '../../shared/game/artist-match.ts';
import {
  completedBingoLine,
  type MusicBingoView,
} from '../../shared/game/music-bingo.ts';
import type { Player } from './voice-round.ts';

type Entrant = number | string;

interface Card {
  songs: number[];
  marked: Set<number>;
  label: string;
}

export function createMusicBingo(
  players: ReadonlyMap<string, Player>,
  songs: readonly ArtistPair[],
  shuffle: (items: number[]) => void,
) {
  const songOrder = songs.map((_, index) => index);
  shuffle(songOrder);
  const members = new Map<string, Entrant>();
  const cards = new Map<Entrant, Card>();
  const layouts = new Set<string>();
  for (const [id, player] of players) {
    const entrant = player.team ?? id;
    members.set(id, entrant);
    if (cards.has(entrant)) {
      continue;
    }
    const card = songs.map((_, index) => index);
    do {
      shuffle(card);
    } while (layouts.has(card.join(',')));
    layouts.add(card.join(','));
    cards.set(entrant, {
      songs: card,
      marked: new Set(),
      label: player.team ? 'Команда ' + player.team : player.name,
    });
  }

  let draw = 0;
  let winningEntrant: Entrant | undefined;
  let winningLine: readonly number[] | undefined;
  const attempts = new Map<Entrant, boolean>();

  return {
    get draw() {
      return draw + 1;
    },
    get clipIndex() {
      return songOrder[draw];
    },
    get exhausted() {
      return draw === songOrder.length - 1;
    },
    get allMarked() {
      return attempts.size === cards.size;
    },

    nextDraw() {
      draw += 1;
      attempts.clear();
    },

    mark(playerId: string, cell: number, marking: boolean) {
      const entrant = members.get(playerId);
      if (entrant === undefined || !Number.isInteger(cell)) {
        return false;
      }
      const card = cards.get(entrant);
      if (!card || card.songs[cell] === undefined || card.marked.has(cell)) {
        return false;
      }
      if (!marking || attempts.has(entrant)) {
        return false;
      }

      const correct = card.songs[cell] === songOrder[draw];
      attempts.set(entrant, correct);
      if (!correct) {
        return true;
      }
      card.marked.add(cell);
      const line = completedBingoLine(card.marked);
      if (line) {
        winningEntrant = entrant;
        winningLine = line;
      }
      return true;
    },

    get hasWinner() {
      return winningEntrant !== undefined;
    },

    view(playerId: string | undefined, marking: boolean): MusicBingoView {
      const entrant = playerId ? members.get(playerId) : undefined;
      const card = entrant === undefined ? undefined : cards.get(entrant);
      const feedback =
        entrant === undefined ? undefined : attempts.get(entrant);
      const winner =
        winningEntrant === undefined
          ? undefined
          : cards.get(winningEntrant)?.label;
      return {
        draw: draw + 1,
        total: songs.length,
        entrants: cards.size,
        answered: attempts.size,
        winner,
        ...(card && {
          ...(marking && feedback === undefined && { canMark: true as const }),
          ...(feedback !== undefined && {
            feedback: feedback ? ('correct' as const) : ('wrong' as const),
          }),
          card: card.songs.map((song, cell) => ({
            ...songs[song],
            marked: card.marked.has(cell),
            ...(entrant === winningEntrant &&
              winningLine?.includes(cell) && { winning: true as const }),
          })),
        }),
      };
    },
  };
}
