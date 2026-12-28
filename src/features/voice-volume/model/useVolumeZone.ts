import { useEffect, useState } from 'react';
import { volumeZoneAt } from '../../../../shared/game/voice-volume';

export interface VolumeClock {
  deadline?: number;
  durationMs: number;
}

export function useVolumeZone({ deadline, durationMs }: VolumeClock) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === undefined) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [deadline]);
  return volumeZoneAt(
    deadline === undefined ? 0 : durationMs - (deadline - now),
  );
}
