import { maxSongTitleLength } from '../../shared/game/song-clip.ts';
import type {
  BlitzEntry,
  TopicBlitzView,
} from '../../shared/game/topic-blitz.ts';
import { wordSearchTitle } from '../../shared/game/word-search.ts';
import type { Player } from './voice-round.ts';

type Entrant = number | string;
type StoredEntry = BlitzEntry & { playerId: string; scope: Entrant };

export function createTopicBlitz(players: ReadonlyMap<string, Player>) {
  const members = new Map(players);
  const responses: StoredEntry[] = [];
  const seen = new Map<Entrant, Set<string>>();
  let pending = 0;

  return {
    get pending() {
      return pending;
    },
    submit(playerId: string, text: string) {
      const player = members.get(playerId);
      const title = text.trim();
      const key = wordSearchTitle(title);
      if (
        !player ||
        !key ||
        title.length > maxSongTitleLength ||
        /[\p{Cc}\p{Zl}\p{Zp}]/u.test(title)
      ) {
        return false;
      }
      const scope = player.team ?? playerId;
      const entries = seen.get(scope) ?? new Set();
      if (entries.has(key)) {
        return false;
      }
      entries.add(key);
      seen.set(scope, entries);
      responses.push({
        id: responses.length + 1,
        title,
        entrant: player.team ? 'Команда ' + player.team : player.name,
        status: 'pending',
        scope,
        playerId,
      });
      pending += 1;
      return true;
    },
    review(id: number, accepted: boolean) {
      const entry = Number.isInteger(id) ? responses[id - 1] : undefined;
      if (!entry || entry.status !== 'pending') {
        return undefined;
      }
      entry.status = accepted ? 'accepted' : 'rejected';
      pending -= 1;
      return entry.playerId;
    },
    view(playerId: string | undefined, reviewing: boolean): TopicBlitzView {
      const scope = playerId
        ? (members.get(playerId)?.team ?? playerId)
        : undefined;
      const visible =
        reviewing && playerId === undefined
          ? responses
          : responses.filter((entry) => entry.scope === scope);
      return {
        total: responses.length,
        pending,
        entries: visible.map(({ id, title, entrant, status }) => ({
          id,
          title,
          entrant,
          status,
        })),
      };
    },
  };
}
