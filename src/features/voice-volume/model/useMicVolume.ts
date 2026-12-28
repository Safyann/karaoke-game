import { useEffect, useRef, useState } from 'react';

type MicPhase = 'idle' | 'requesting' | 'ambient' | 'singing' | 'ready';

interface MicSession {
  context: AudioContext;
  stream?: MediaStream;
  frame?: number;
}

function release(session: MicSession | null) {
  if (!session) {
    return;
  }
  if (session.frame !== undefined) {
    cancelAnimationFrame(session.frame);
  }
  session.stream?.getTracks().forEach((track) => track.stop());
  if (session.context.state !== 'closed') {
    void session.context.close().catch(() => undefined);
  }
}

function percentile(samples: number[], fraction: number, fallback: number) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * fraction)] ?? fallback;
}

export function useMicVolume() {
  const [phase, setPhase] = useState<MicPhase>('idle');
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');
  const current = useRef<MicSession | null>(null);
  const reading = useRef({ level: 0, at: 0 });

  useEffect(
    () => () => {
      release(current.current);
      current.current = null;
    },
    [],
  );

  function stop() {
    const session = current.current;
    current.current = null;
    release(session);
    setPhase('idle');
    setLevel(0);
    reading.current = { level: 0, at: 0 };
  }

  async function start() {
    if (current.current) {
      return;
    }
    setError('');
    setPhase('requesting');
    let session: MicSession | undefined;
    try {
      const context = new AudioContext();
      session = { context };
      current.current = session;
      const resumed = context.resume().catch(() => undefined);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: false,
          echoCancellation: true,
          noiseSuppression: false,
        },
      });
      if (current.current !== session) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      session.stream = stream;
      await resumed;
      if (current.current !== session) {
        return;
      }
      if (context.state !== 'running') {
        throw new Error('Audio context unavailable');
      }
      const active = session;
      stream.getAudioTracks()[0]?.addEventListener(
        'ended',
        () => {
          if (current.current !== active) {
            return;
          }
          stop();
          setError('Микрофон отключился. Включи его заново.');
        },
        { once: true },
      );

      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const ambient: number[] = [];
      const voice: number[] = [];
      const calibrationStarted = performance.now();
      let updated = 0;
      let stage: MicPhase = 'ambient';
      let minimum = -55;
      let normal = -25;
      let smoothed = 0;
      setPhase(stage);

      function measure(time: number) {
        if (current.current !== active) {
          return;
        }
        if (time - updated >= 65) {
          updated = time;
          analyser.getFloatTimeDomainData(samples);
          let power = 0;
          for (const sample of samples) {
            power += sample * sample;
          }
          const decibels =
            10 * Math.log10(Math.max(power / samples.length, 1e-8));
          const elapsed = time - calibrationStarted;
          if (elapsed < 1000) {
            ambient.push(decibels);
          } else if (elapsed < 3000) {
            if (stage === 'ambient') {
              stage = 'singing';
              setPhase(stage);
            }
            if (elapsed >= 1300) {
              voice.push(decibels);
            }
          } else if (stage !== 'ready') {
            minimum = percentile(ambient, 0.75, -55);
            normal = percentile(voice, 0.7, -25);
            if (normal - minimum < 6) {
              stop();
              setError(
                'Голос слился с фоном. Попробуй настроить микрофон ещё раз.',
              );
              return;
            }
            stage = 'ready';
            setPhase(stage);
          }
          if (stage === 'ready') {
            const next = Math.min(
              1,
              Math.max(
                0,
                (0.55 * (decibels - minimum - 3)) /
                  Math.max(6, normal - minimum - 3),
              ),
            );
            smoothed = smoothed * 0.35 + next * 0.65;
            reading.current = { level: smoothed, at: time };
            setLevel(smoothed);
          }
        }
        active.frame = requestAnimationFrame(measure);
      }
      active.frame = requestAnimationFrame(measure);
    } catch (failure) {
      if (session && current.current !== session) {
        return;
      }
      stop();
      setError(
        failure instanceof DOMException && failure.name === 'NotAllowedError'
          ? 'Разреши доступ к микрофону в браузере и попробуй снова.'
          : 'Не удалось включить микрофон.',
      );
    }
  }

  return { phase, level, error, reading, start, stop };
}
