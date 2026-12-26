import { teamForPosition } from '../../shared/game/teams.ts';
import { roundStarts } from '../models/game-themes.ts';
import type { GameTheme } from '../models/game-themes.ts';

function startsSongTurn(question: GameTheme['questions'][number] | undefined) {
  return (
    question?.songSection === 'verse' || question?.kind === 'finish-chorus'
  );
}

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
    if (!startsSongTurn(first)) {
      start += 1;
      continue;
    }

    let end = start + 1;
    while (startsSongTurn(rounds[end]) && rounds[end].kind === first.kind)
      end += 1;
    if ((end - start) % teamCount !== 0) {
      return {
        turns,
        error:
          first.kind === 'finish-chorus'
            ? 'Добавьте каждой команде своё задание «Допой припев».'
            : 'Добавьте каждой команде по куплету и припеву в песенном блоке.',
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
