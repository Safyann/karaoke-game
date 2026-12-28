import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import styles from './EditGameForm.module.css';

interface ClipPreviewProps {
  src: string;
  title: string;
  startSeconds?: number;
  endSeconds?: number;
  playerRef?: RefObject<HTMLAudioElement | null>;
  showPlayer?: boolean;
  playLabel?: string;
}

export function ClipPreview({
  src,
  title,
  startSeconds,
  endSeconds,
  playerRef,
  showPlayer = true,
  playLabel = 'Прослушать отрывок',
}: ClipPreviewProps) {
  const localAudio = useRef<HTMLAudioElement>(null);
  const audio = playerRef ?? localAudio;
  const stopAt = useRef<number | undefined>(undefined);
  const frame = useRef(0);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const validBounds =
    startSeconds !== undefined &&
    endSeconds !== undefined &&
    Number.isFinite(startSeconds) &&
    Number.isFinite(endSeconds) &&
    startSeconds >= 0 &&
    endSeconds > startSeconds;

  useEffect(() => {
    const player = audio.current;
    return () => {
      cancelAnimationFrame(frame.current);
      player?.pause();
      stopAt.current = undefined;
    };
  }, [audio, src, startSeconds, endSeconds]);

  function finish() {
    cancelAnimationFrame(frame.current);
    stopAt.current = undefined;
    setPreviewing(false);
  }

  function enforceLimit(player: HTMLAudioElement) {
    const end = stopAt.current;
    if (end === undefined || player.currentTime < end) {
      return;
    }
    player.pause();
    player.currentTime = end;
    finish();
  }

  function watchLimit(player: HTMLAudioElement) {
    enforceLimit(player);
    if (stopAt.current !== undefined && !player.paused && !player.ended) {
      frame.current = requestAnimationFrame(() => watchLimit(player));
    }
  }

  async function play() {
    const player = audio.current;
    if (!player || !validBounds || stopAt.current !== undefined) {
      return;
    }
    setError('');
    if (
      Number.isFinite(player.duration) &&
      (startSeconds >= player.duration || endSeconds > player.duration + 0.1)
    ) {
      setError('Границы отрывка выходят за пределы записи.');
      return;
    }
    stopAt.current = endSeconds;
    setPreviewing(true);
    try {
      player.currentTime = startSeconds;
      await player.play();
      if (stopAt.current === endSeconds && audio.current === player) {
        watchLimit(player);
      }
    } catch {
      if (audio.current !== player || stopAt.current !== endSeconds) {
        return;
      }
      finish();
      setError('Не удалось воспроизвести отрывок.');
    }
  }

  return (
    <div className={styles.clipPreview}>
      <audio
        ref={audio}
        src={src}
        controls={showPlayer}
        preload="metadata"
        aria-label={`Запись «${title}»`}
        onTimeUpdate={({ currentTarget }) => enforceLimit(currentTarget)}
        onPause={finish}
        onEnded={finish}
        onError={() => {
          finish();
          setError('Не удалось загрузить запись.');
        }}
      />
      <button
        type="button"
        className={styles.secondary}
        disabled={!validBounds}
        onClick={() => {
          if (!previewing) {
            void play();
            return;
          }
          audio.current?.pause();
          finish();
        }}
      >
        {previewing ? 'Остановить отрывок' : playLabel}
      </button>
      {error && <p role="status">{error}</p>}
    </div>
  );
}
