import { teamForPosition } from '../../shared/game/teams.ts';
import { roundStarts } from '../models/game-themes.ts';
import type { GameTheme } from '../models/game-themes.ts';

export function planTeamTurns(
  questions: GameTheme['questions'],
  teamCount: number,
) {
  const rounds = roundStarts(questions).map((start) => questions[start]);
  const turns = rounds.map((_, index) =>
    teamCount ? teamForPosition(index + 1, teamCount) : undefined,
  );
  if (!teamCount) return { turns };

  for (let start = 0; start < rounds.length;) {
    const first = rounds[start];
    if (first.songSection !== 'verse') {
      start += 1;
      continue;
    }

    let end = start + 1;
    while (
      rounds[end]?.songSection === 'verse' &&
      rounds[end].kind === first.kind
    )
      end += 1;
    if ((end - start) % teamCount !== 0) {
      return {
        turns,
        error: 'Добавьте каждой команде по куплету и припеву в песенном блоке.',
      };
    }

    for (let cycle = start; cycle < end; cycle += teamCount) {
      const songs = rounds
        .slice(cycle, cycle + teamCount)
        .map(({ songId }) => songId);
      if (new Set(songs).size !== teamCount) {
        return {
          turns,
          error:
            'В одном песенном блоке у каждой команды должна быть своя песня.',
        };
      }
      for (let offset = 0; offset < teamCount; offset += 1) {
        turns[cycle + offset] = offset + 1;
      }
    }
    start = end;
  }
  return { turns };
}
