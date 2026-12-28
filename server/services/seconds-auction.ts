import {
  auctionBidOptions,
  type AuctionSeconds,
} from '../../shared/game/seconds-auction.ts';
import type { Player } from './voice-round.ts';

type Entrant = number | string;
type Bid = { entrant: Entrant; seconds: AuctionSeconds };

export function createSecondsAuction(
  players: ReadonlyMap<string, Player>,
  teamCount: number,
) {
  const members = new Map<string, Entrant>();
  const labels = new Map<Entrant, string>();
  for (const [id, player] of players) {
    const entrant = teamCount ? player.team : id;
    if (entrant === undefined) {
      continue;
    }
    members.set(id, entrant);
    labels.set(
      entrant,
      typeof entrant === 'number' ? 'Команда ' + entrant : player.name,
    );
  }

  const bids = new Map<Entrant, Bid>();
  let queue: Bid[] | undefined;
  let attempt = 0;
  let winner: string | undefined;

  return {
    get entrantCount() {
      return labels.size;
    },
    get bidCount() {
      return bids.size;
    },
    get isBidding() {
      return queue === undefined;
    },
    get current() {
      const current = queue?.[attempt];
      if (!current) {
        return undefined;
      }
      return {
        attempt,
        seconds: current.seconds,
        label: labels.get(current.entrant) ?? '',
      };
    },
    get winner() {
      return winner;
    },
    canBid(playerId: string) {
      const entrant = members.get(playerId);
      return entrant !== undefined && queue === undefined && !bids.has(entrant);
    },
    ownBid(playerId: string) {
      const entrant = members.get(playerId);
      return entrant === undefined ? undefined : bids.get(entrant)?.seconds;
    },
    submitBid(playerId: string, value: number) {
      const entrant = members.get(playerId);
      const seconds = auctionBidOptions.find((option) => option === value);
      if (entrant === undefined || seconds === undefined) {
        return false;
      }
      const previous = bids.get(entrant);
      if (previous) {
        return previous.seconds === seconds;
      }
      if (queue) {
        return false;
      }
      bids.set(entrant, { entrant, seconds });
      return true;
    },
    closeBids() {
      queue = [...bids.values()].sort((a, b) => a.seconds - b.seconds);
    },
    canGuess(playerId: string) {
      const current = queue?.[attempt];
      return !!current && members.get(playerId) === current.entrant;
    },
    nextAttempt() {
      attempt += 1;
    },
    declareWinner() {
      const current = queue?.[attempt];
      if (current) {
        winner = labels.get(current.entrant);
      }
    },
  };
}
