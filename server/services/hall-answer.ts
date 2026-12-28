import type { ArtistPair } from '../../shared/game/artist-match.ts';
import type {
  HallAnswerView,
  HallStage,
} from '../../shared/game/hall-answer.ts';
import type { Player } from './voice-round.ts';

type Entrant = number | string;

export function createHallAnswer(
  players: ReadonlyMap<string, Player>,
  songs: readonly ArtistPair[],
  savedVotes?: readonly number[],
) {
  const members = new Map(players);
  const entrants = new Set(
    [...members].map(([id, player]) => player.team ?? id),
  );
  const ballots = new Map<string, number>();
  const guesses = new Map<Entrant, { id: string; option: number }>();
  let stage: HallStage = savedVotes ? 'guess' : 'survey';

  function results() {
    const votes = savedVotes ? [...savedVotes] : songs.map(() => 0);
    for (const option of ballots.values()) {
      votes[option] += 1;
    }
    const maximum = Math.max(0, ...votes);
    return {
      votes,
      leaders:
        maximum > 0
          ? votes.flatMap((count, index) => (count === maximum ? [index] : []))
          : [],
    };
  }

  return {
    get isSurvey() {
      return stage === 'survey';
    },
    get hasResponses() {
      return ballots.size > 0;
    },
    get complete() {
      return stage === 'survey'
        ? ballots.size === members.size
        : guesses.size === entrants.size;
    },
    openGuessing() {
      stage = 'guess';
    },
    choose(playerId: string, sentStage: HallStage, option: number) {
      const player = members.get(playerId);
      if (
        !player ||
        sentStage !== stage ||
        !Number.isInteger(option) ||
        !songs[option]
      ) {
        return false;
      }
      if (stage === 'survey') {
        if (ballots.has(playerId)) {
          return ballots.get(playerId) === option;
        }
        ballots.set(playerId, option);
      } else {
        const scope = player.team ?? playerId;
        if (guesses.has(scope)) {
          return guesses.get(scope)?.option === option;
        }
        guesses.set(scope, { id: playerId, option });
      }
      return true;
    },
    scorers() {
      const { leaders } = results();
      return [...guesses.values()]
        .filter(({ option }) => leaders.includes(option))
        .map(({ id }) => id);
    },
    view(playerId: string | undefined, revealed: boolean): HallAnswerView {
      const isSurvey = stage === 'survey';
      const player = playerId ? members.get(playerId) : undefined;
      const scope = player?.team ?? playerId;
      const ownChoice =
        scope !== undefined && playerId
          ? isSurvey
            ? ballots.get(playerId)
            : guesses.get(scope)?.option
          : undefined;
      return {
        stage: revealed ? 'result' : stage,
        songs,
        responses: isSurvey ? ballots.size : guesses.size,
        participants: isSurvey ? members.size : entrants.size,
        ownChoice,
        ...(!revealed &&
          player &&
          ownChoice === undefined && { canChoose: true as const }),
        ...(revealed && { results: results() }),
      };
    },
  };
}
