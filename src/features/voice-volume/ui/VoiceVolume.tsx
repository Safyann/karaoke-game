import { useEffect, useState } from 'react';
import { volumeZoneAt } from '../../../../shared/game/voice-volume';
import { Button } from '../../../shared/ui';
import { useMicVolume } from '../model/useMicVolume';
import styles from './VoiceVolume.module.css';

interface VolumeClock {
  deadline?: number;
  durationMs: number;
}

function useVolumeZone({ deadline, durationMs }: VolumeClock) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (deadline === undefined) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [deadline]);
  return volumeZoneAt(
    deadline === undefined ? 0 : durationMs - (deadline - now),
  );
}

export function VoiceVolumeTarget(clock: VolumeClock) {
  const zone = useVolumeZone(clock);
  return (
    <p className={styles.target}>
      Цель: <strong>{zone.label}</strong>
    </p>
  );
}

interface VoiceVolumeProps extends VolumeClock {
  roundId: string;
  question: number;
  onSample: (roundId: string, question: number, level: number) => Promise<void>;
}

const instructions = {
  idle: 'Настрой микрофон до начала песни.',
  requesting: 'Жду разрешение на микрофон…',
  ambient: 'Секунду помолчи, измеряю фон.',
  singing: 'Теперь спой пару секунд обычным голосом.',
  ready: 'Микрофон готов.',
};

export function VoiceVolume({
  deadline,
  durationMs,
  roundId,
  question,
  onSample,
}: VoiceVolumeProps) {
  const zone = useVolumeZone({ deadline, durationMs });
  const { phase, level, error, reading, start, stop } = useMicVolume();
  const [deliveryError, setDeliveryError] = useState(false);
  const playing = deadline !== undefined;
  const available =
    window.isSecureContext &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' &&
    typeof window.AudioContext === 'function';

  useEffect(() => {
    if (phase !== 'ready' || !playing) return;
    let mounted = true;
    let sending = false;
    function sample() {
      const result = reading.current;
      if (sending || performance.now() - result.at >= 500) return;
      sending = true;
      void onSample(roundId, question, result.level)
        .then(
          () => {
            if (mounted) setDeliveryError(false);
          },
          () => {
            if (mounted) setDeliveryError(true);
          },
        )
        .finally(() => {
          sending = false;
        });
    }
    sample();
    const timer = window.setInterval(sample, 330);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [onSample, phase, playing, question, reading, roundId]);

  if (!available) {
    return (
      <p role="status">
        {window.isSecureContext
          ? 'В этом браузере микрофон недоступен.'
          : 'Открой ссылку комнаты по доверенному HTTPS, чтобы включить микрофон.'}
      </p>
    );
  }

  const inZone = level >= zone.min && level <= zone.max;
  let message: string = instructions[phase];
  if (phase === 'ready' && playing) {
    if (inZone) message = 'В зоне. Продолжай петь!';
    else if (level < zone.min) message = 'Пой чуть громче.';
    else message = 'Пой тише.';
  }

  return (
    <div className={styles.volume}>
      <p className={styles.target} aria-live="polite">
        Цель: <strong>{zone.label}</strong>
      </p>
      <div
        className={styles.meter}
        data-in-zone={inZone && playing && phase === 'ready'}
        role="meter"
        aria-label="Громкость голоса"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(level * 100)}
      >
        <span className={styles.fill} style={{ width: `${level * 100}%` }} />
        <span
          className={styles.zone}
          style={{
            left: `${zone.min * 100}%`,
            width: `${(zone.max - zone.min) * 100}%`,
          }}
        />
      </div>
      <p aria-live={phase === 'ready' && playing ? 'off' : 'polite'}>
        {message}
      </p>
      {phase === 'idle' ? (
        <Button onClick={() => void start()}>Включить микрофон</Button>
      ) : (
        <Button onClick={stop}>Выключить микрофон</Button>
      )}
      {error && <p role="status">{error}</p>}
      {deliveryError && (
        <p role="status">Связь прервалась. Жду подключения к комнате.</p>
      )}
    </div>
  );
}
