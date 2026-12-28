import {
  volumeBucketMs,
  volumeZoneAt,
} from '../../shared/game/voice-volume.ts';

export function createVolumeTracker() {
  const players = new Map<string, { lastBucket: number; heldMs: number }>();
  return {
    heldMs: (id: string) => players.get(id)?.heldMs ?? 0,
    sample(id: string, level: number, elapsedMs: number, durationMs: number) {
      if (
        !Number.isFinite(level) ||
        level < 0 ||
        level > 1 ||
        elapsedMs < 0 ||
        elapsedMs >= durationMs
      ) {
        return false;
      }
      const bucket = Math.floor(elapsedMs / volumeBucketMs);
      const previous = players.get(id);
      if (previous && bucket <= previous.lastBucket) {
        return false;
      }
      const bucketStart = bucket * volumeBucketMs;
      const { min, max } = volumeZoneAt(bucketStart);
      const hit = level >= min && level <= max;
      players.set(id, {
        lastBucket: bucket,
        heldMs:
          (previous?.heldMs ?? 0) +
          (hit ? Math.min(volumeBucketMs, durationMs - bucketStart) : 0),
      });
      return true;
    },
  };
}
