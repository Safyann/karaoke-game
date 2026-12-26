export const maxRoomPlayers = 32;

export function teamForPosition(position: number, teamCount: number) {
  return ((position - 1) % teamCount) + 1;
}
