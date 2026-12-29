import { useEffect, useRef, useState } from 'react';
import { singFreezeStage } from '../../../../shared/game/song-clip';
import { Button } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

interface RoundAudioProps {
  src?: string;
  startSeconds?: number;
  endSeconds?: number;
  ready: boolean;
  busy: boolean;
  allowReplay?: boolean;
  silenceInMiddle?: boolean;
  playLabel?: string;
  onPlayback?: () => void;
  onClipEnd?: () => void;
  onPosition?: (seconds: number) => void;
  onSkip?: () => void;
  skipDisabled?: boolean;
}

export function RoundAudio({
  src,
  startSeconds = 0,
  endSeconds,
  ready,
  busy,
  allowReplay = true,
  silenceInMiddle = false,
  playLabel,
  onPlayback,
  onClipEnd,
  onPosition,
  onSkip,
  skipDisabled = busy,
}: RoundAudioProps) {
  const audio = useRef<HTMLAudioElement>(null);
  const clipFinished = useRef(false);
  const [starting, setStarting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = audio.current;
    return () => element?.pause();
  }, [src]);

  useEffect(() => {
    const element = audio.current;
    if (!element || !silenceInMiddle || !playing || endSeconds === undefined) {
      return;
    }
    const duration = endSeconds - startSeconds;
    let frame = 0;
    const followAudio = () => {
      element.muted =
        singFreezeStage(element.currentTime - startSeconds, duration) ===
        'silent';
      frame = requestAnimationFrame(followAudio);
    };
    followAudio();
    return () => cancelAnimationFrame(frame);
  }, [silenceInMiddle, playing, startSeconds, endSeconds]);

  async function play() {
    const element = audio.current;
    if (!element || starting) {
      return;
    }
    setStarting(true);
    setError('');
    try {
      if (
        startSeconds >= element.duration ||
        (endSeconds !== undefined && endSeconds > element.duration + 0.1)
      ) {
        setError('Границы фрагмента выходят за пределы записи.');
        return;
      }
      element.currentTime = startSeconds;
      if (silenceInMiddle) {
        element.muted = false;
      }
      clipFinished.current = false;
      await element.play();
      if (audio.current !== element) {
        return;
      }
      setPlaying(!element.ended);
      if (ready) {
        onPlayback?.();
      }
    } catch {
      if (audio.current === element) {
        setError('Не удалось воспроизвести запись. Попробуйте ещё раз.');
      }
    } finally {
      if (audio.current === element) {
        setStarting(false);
      }
    }
  }

  function finishClip() {
    setPlaying(false);
    if (clipFinished.current) {
      return;
    }
    clipFinished.current = true;
    onClipEnd?.();
  }

  return (
    <div className={styles.audio}>
      {src && (
        <audio
          ref={audio}
          src={src}
          preload="metadata"
          onTimeUpdate={(event) => {
            const element = event.currentTarget;
            onPosition?.(element.currentTime);
            if (endSeconds === undefined) {
              return;
            }
            if (silenceInMiddle) {
              element.muted =
                singFreezeStage(
                  element.currentTime - startSeconds,
                  endSeconds - startSeconds,
                ) === 'silent';
            }
            if (element.currentTime < endSeconds) {
              return;
            }
            element.pause();
            finishClip();
          }}
          onEnded={finishClip}
          onError={() =>
            setError('Аудиофайл не загрузился. Можно пропустить задание.')
          }
        />
      )}
      <div className={styles.audioActions}>
        {src && !playing && (ready || allowReplay) && (
          <Button onClick={() => void play()} disabled={busy || starting}>
            {playLabel ??
              (ready ? 'Включить минусовку' : 'Воспроизвести ещё раз')}
          </Button>
        )}
        {ready && onSkip && (
          <button
            className={styles.skip}
            type="button"
            disabled={skipDisabled}
            onClick={() => {
              audio.current?.pause();
              onSkip();
            }}
          >
            Пропустить задание
          </button>
        )}
      </div>
      {playing && <p role="status">Аудио играет</p>}
      {(error || !src) && (
        <p role="alert">{error || 'Аудиозапись недоступна.'}</p>
      )}
    </div>
  );
}
