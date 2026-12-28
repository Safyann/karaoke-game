import type { FinalWagerView } from '../../shared/game/final-wager.ts';
import type { Player } from './voice-round.ts';

interface Entrant {
  label: string;
  members: Player[];
  balance: number;
  stake?: number;
  correct?: boolean;
  delta: number;
}

export function createFinalWager(players: ReadonlyMap<string, Player>) {
  const members = new Map<string, Entrant>();
  const entrants = new Map<number | string, Entrant>();
  for (const [id, player] of players) {
    const key = player.team ?? id;
    const entrant = entrants.get(key) ?? {
      label: player.team ? 'Команда ' + player.team : player.name,
      members: [],
      balance: 0,
      delta: 0,
    };
    entrant.members.push(player);
    entrant.balance += player.score;
    entrants.set(key, entrant);
    members.set(id, entrant);
  }

  let stage: FinalWagerView['stage'] = 'bet';
  const all = [...entrants.values()];
  function responses() {
    return all.filter((entry) =>
      stage === 'bet' ? entry.stake !== undefined : entry.correct !== undefined,
    ).length;
  }

  return {
    get stage() {
      return stage;
    },
    get complete() {
      return responses() === all.length;
    },
    bet(playerId: string, stake: number) {
      const entrant = members.get(playerId);
      if (
        !entrant ||
        !Number.isSafeInteger(stake) ||
        stake < 0 ||
        stake > entrant.balance
      ) {
        return false;
      }
      if (entrant.stake !== undefined) {
        return entrant.stake === stake;
      }
      if (stage !== 'bet') {
        return false;
      }
      entrant.stake = stake;
      return true;
    },
    closeBets() {
      for (const entrant of all) {
        entrant.stake ??= 0;
      }
      stage = 'clip';
    },
    openGuessing() {
      stage = 'guess';
    },
    guess(playerId: string, correct: boolean) {
      const entrant = members.get(playerId);
      if (stage !== 'guess' || !entrant || entrant.correct !== undefined) {
        return false;
      }
      entrant.correct = correct;
      return true;
    },
    finish() {
      if (stage === 'guess') {
        for (const entrant of all) {
          const stake = entrant.stake ?? 0;
          entrant.delta = entrant.correct ? stake : -stake;
          if (entrant.delta > 0) {
            entrant.members[0].score += stake;
          }
          if (entrant.delta < 0) {
            let remaining = stake;
            for (const player of entrant.members) {
              const deduction = Math.min(remaining, player.score);
              player.score -= deduction;
              remaining -= deduction;
            }
          }
        }
      }
      stage = 'result';
    },
    view(playerId?: string): FinalWagerView {
      const entrant = playerId ? members.get(playerId) : undefined;
      const canSubmit =
        entrant &&
        ((stage === 'bet' && entrant.stake === undefined) ||
          (stage === 'guess' && entrant.correct === undefined));
      return {
        stage,
        participants: all.length,
        responses: responses(),
        ...(entrant && { available: entrant.balance, stake: entrant.stake }),
        ...(canSubmit && { canSubmit: true as const }),
        ...(stage === 'result' && {
          results: all.map(({ label, stake, delta }) => ({
            label,
            stake: stake ?? 0,
            delta,
          })),
        }),
      };
    },
  };
}
