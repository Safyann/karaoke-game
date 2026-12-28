import styles from './VoiceVolume.module.css';
import { useVolumeZone } from '../model/useVolumeZone';
import type { VolumeClock } from '../model/useVolumeZone';

export function VoiceVolumeTarget(clock: VolumeClock) {
  const zone = useVolumeZone(clock);
  return (
    <p className={styles.target}>
      Цель: <strong>{zone.label}</strong>
    </p>
  );
}
