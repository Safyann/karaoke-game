export const volumeBucketMs = 500;
export const maxVolumePoints = 10;

const volumeZones = [
  { label: 'Ровно', min: 0.42, max: 0.68 },
  { label: 'Тише', min: 0.23, max: 0.45 },
  { label: 'Чуть громче', min: 0.64, max: 0.87 },
];

export function volumeZoneAt(elapsedMs: number) {
  const index = Math.floor(Math.max(0, elapsedMs) / 6000) % volumeZones.length;
  return volumeZones[index];
}

export function volumePoints(heldMs: number, durationMs: number) {
  return durationMs > 0
    ? Math.round((Math.min(heldMs, durationMs) / durationMs) * maxVolumePoints)
    : 0;
}
