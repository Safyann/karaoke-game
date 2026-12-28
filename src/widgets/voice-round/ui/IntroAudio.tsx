import { useEffect, useRef, useState } from 'react';
import { introStages } from '../../../../shared/game/intro-stages';
import { Button } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

interface IntroAudioProps {
  src?: string;
  ready: boolean;
  step: number;
  busy: boolean;
  onPlayback: (step: number) => void;
  onSkip: () => void;
}

export function IntroAudio({
  src,
  ready,
  step,
  busy,
  onPlayback,
  onSkip,
}: IntroAudioProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<number>(0);
  const stopAt = useRef(0);
  const [duration, setDuration] = useState<number>();
  const [starting, setStarting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const current = introStages[step];
  const next = introStages[step + 1];

  useEffect(() => {
    const element = audio.current;
    return () => {
      cancelAnimationFrame(frame.current);
      element?.pause();
    };
  }, [src]);

  function enforceLimit() {
    const element = audio.current;
    if (element && !element.paused && element.currentTime >= stopAt.current) {
      element.pause();
    }
  }

  function watchLimit() {
    enforceLimit();
    if (audio.current && !audio.current.paused && !audio.current.ended) {
      frame.current = requestAnimationFrame(watchLimit);
    }
  }

  async function play(targetStep: number) {
    const element = audio.current;
    const target = introStages[targetStep];
    if (!element || !target || starting || playing) {
      return;
    }
    if (duration === undefined || duration < target.seconds) {
      setError(`Запись короче ${target.seconds} секунд.`);
      return;
    }
    setStarting(true);
    setError('');
    try {
      stopAt.current = target.seconds;
      element.currentTime = !ready && targetStep > step ? current.seconds : 0;
      await element.play();
      if (audio.current !== element) {
        return;
      }
      setPlaying(!element.paused && !element.ended);
      cancelAnimationFrame(frame.current);
      watchLimit();
      if (ready || targetStep > step) {
        onPlayback(targetStep);
      }
    } catch {
      if (audio.current === element) {
        setError('Не удалось воспроизвести отрывок.');
      }
    } finally {
      if (audio.current === element) {
        setStarting(false);
      }
    }
  }

  return (
    <div className={styles.audio}>
      {src && (
        <audio
          ref={audio}
          src={src}
          preload="metadata"
          onLoadedMetadata={(event) =>
            setDuration(event.currentTarget.duration)
          }
          onTimeUpdate={enforceLimit}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onError={() => setError('Аудиофайл не загрузился.')}
        />
      )}
      <div className={styles.audioActions}>
        {src && ready && (
          <Button
            onClick={() => void play(0)}
            disabled={busy || starting || playing || duration === undefined}
          >
            Включить 2 секунды
          </Button>
        )}
        {src && !ready && next && (
          <Button
            onClick={() => void play(step + 1)}
            disabled={busy || starting || playing}
          >
            Продолжить до {next.seconds} секунд
          </Button>
        )}
        {src && !ready && (
          <button
            className={styles.skip}
            type="button"
            disabled={busy || starting || playing}
            onClick={() => void play(step)}
          >
            Повторить открытый отрывок
          </button>
        )}
        {ready && (
          <button
            className={styles.skip}
            type="button"
            disabled={busy}
            onClick={() => {
              audio.current?.pause();
              onSkip();
            }}
          >
            Пропустить задание
          </button>
        )}
      </div>
      {playing && <p role="status">Отрывок играет</p>}
      {(error || !src) && <p role="alert">{error || 'Запись недоступна.'}</p>}
    </div>
  );
}
