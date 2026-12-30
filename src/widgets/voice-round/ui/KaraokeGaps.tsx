import { Fragment, useEffect, useRef, useState } from 'react';
import { karaokeRecognitionGraceMs } from '../../../../shared/game/karaoke-gaps';
import type { KaraokeGapsView } from '../../../../shared/game/karaoke-gaps';
import type { Round } from '../../../entities/room';
import { createSpeechRecognition } from '../../../features/voice-answer';
import type { Recognition } from '../../../features/voice-answer';
import { Button } from '../../../shared/ui';
import { RoundAudio } from './RoundAudio';
import styles from './VoiceRound.module.css';

type KaraokeRound = Round & { karaokeGaps: KaraokeGapsView };

export function KaraokeGapsDisplay({
  round,
  playbackPosition,
}: {
  round: KaraokeRound;
  playbackPosition?: number;
}) {
  const { start, end, lines, hits, total } = round.karaokeGaps;
  const deadline =
    round.phase === 'answering' ? round.localDeadline : undefined;
  const [now, setNow] = useState(Date.now);
  const followsPlayer = playbackPosition !== undefined;
  useEffect(() => {
    if (deadline === undefined || followsPlayer) {
      return;
    }
    const timer = window.setInterval(() => setNow(Date.now()), 50);
    return () => window.clearInterval(timer);
  }, [deadline, followsPlayer]);

  if (round.phase === 'revealed' || round.phase === 'finished') {
    const checkedLines = lines.filter((line) =>
      line.some(({ result }) => result),
    );
    return (
      <>
        <p className={styles.karaokeScore}>
          Попадания:{' '}
          <strong>
            {hits} из {total}
          </strong>
        </p>
        <ul
          className={styles.karaokeResults}
          role="list"
          aria-label="Проверенные строки"
        >
          {checkedLines.map((line) => (
            <li key={line[0].at}>
              {line.map(({ at, text, result }, index) => (
                <Fragment key={at}>
                  {index > 0 && ' '}
                  {result ? (
                    <strong data-correct={result.correct}>
                      {result.word}{' '}
                      <span
                        role="img"
                        aria-label={
                          result.correct ? 'Засчитано' : 'Не засчитано'
                        }
                      >
                        {result.correct ? '✓' : '×'}
                      </span>
                    </strong>
                  ) : (
                    text
                  )}
                </Fragment>
              ))}
            </li>
          ))}
        </ul>
      </>
    );
  }
  const position =
    playbackPosition ??
    (deadline === undefined
      ? start
      : Math.max(
          start,
          end - (deadline - karaokeRecognitionGraceMs - now) / 1000,
        ));
  const nextLine = lines.findIndex((words) => words[0].at > position);
  const activeLine =
    nextLine === -1 ? lines.length - 1 : Math.max(0, nextLine - 1);
  const firstLine = activeLine - (activeLine % 2);
  const activeWords = lines[activeLine];
  const nextWord = activeWords.findIndex(({ at }) => at > position);
  const activeWord =
    round.phase === 'answering'
      ? activeWords[nextWord === -1 ? activeWords.length - 1 : nextWord - 1]?.at
      : undefined;
  return (
    <>
      <div className={styles.karaokeLyrics}>
        {lines.slice(firstLine, firstLine + 2).map((line) => (
          <p key={line[0].at} className={styles.karaokeLine}>
            {line.map(({ at, text, gap, result }) => (
              <span
                key={at}
                className={gap ? styles.karaokeGap : undefined}
                data-sung={activeWord !== undefined && at <= activeWord}
                data-current={at === activeWord}
              >
                {result ? (
                  <strong className={styles.karaokeHit}>
                    <span aria-hidden="true">✓ </span>
                    {result.word}
                  </strong>
                ) : gap ? (
                  <span role="img" aria-label="Пропуск" />
                ) : (
                  text
                )}
              </span>
            ))}
          </p>
        ))}
      </div>
      <p role="status">
        Попадания: {hits} из {total}
      </p>
    </>
  );
}

export function KaraokeHost({
  round,
  audioUrl,
  busy,
  onPlayback,
  onSkipAudio,
  onRestart,
  onTranscript,
}: {
  round: KaraokeRound;
  audioUrl?: string;
  busy: boolean;
  onPlayback: () => void;
  onSkipAudio: () => void;
  onRestart: (attempt: number) => void;
  onTranscript: (text: string, attempt: number) => Promise<void>;
}) {
  const listening = useRef<Recognition | null>(null);
  const phase = useRef(round.phase);
  const send = useRef(onTranscript);
  const playbackAttempt = useRef<number | null>(null);
  const keepListening = useRef(false);
  const [micReady, setMicReady] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState('');
  const [deliveryError, setDeliveryError] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState<number>();
  const [startedHere, setStartedHere] = useState(false);

  useEffect(() => {
    send.current = onTranscript;
    phase.current = round.phase;
    if (round.phase === 'revealed') {
      keepListening.current = false;
      listening.current?.abort();
    }
  }, [onTranscript, round.phase]);

  useEffect(
    () => () => {
      keepListening.current = false;
      const recognition = listening.current;
      listening.current = null;
      recognition?.abort();
    },
    [],
  );

  function enableMicrophone() {
    const recognition = createSpeechRecognition();
    if (!recognition) {
      setError(
        'Здесь недоступно распознавание речи. Откройте экран ведущего в Chrome по HTTPS.',
      );
      return;
    }
    keepListening.current = true;
    listening.current = recognition;
    setError('');
    setRequesting(true);
    recognition.lang = 'ru-RU';
    recognition.continuous = true;
    recognition.onstart = () => {
      if (listening.current === recognition) {
        setRequesting(false);
        setMicReady(true);
      }
    };
    recognition.onresult = ({ resultIndex, results }) => {
      const attempt = playbackAttempt.current;
      if (
        listening.current !== recognition ||
        attempt === null ||
        phase.current !== 'answering'
      ) {
        return;
      }
      const transcript = Array.from(results)
        .slice(resultIndex)
        .filter(({ isFinal }) => isFinal)
        .map((result) => result[0].transcript)
        .join(' ')
        .trim()
        .slice(0, 500);
      if (transcript) {
        void send.current(transcript, attempt).then(
          () => setDeliveryError(false),
          () => setDeliveryError(true),
        );
      }
    };
    recognition.onerror = ({ error: reason }) => {
      if (
        listening.current !== recognition ||
        reason === 'no-speech' ||
        reason === 'aborted'
      ) {
        return;
      }
      keepListening.current = false;
      setError(
        'Распознавание остановилось. Проверьте доступ к микрофону и включите его снова.',
      );
      setMicReady(false);
      setRequesting(false);
    };
    recognition.onend = () => {
      if (listening.current !== recognition) {
        return;
      }
      if (keepListening.current && phase.current === 'answering') {
        try {
          recognition.start();
          return;
        } catch {
          setError('Микрофон отключился. Включите его снова.');
        }
      }
      listening.current = null;
      setMicReady(false);
      setRequesting(false);
    };
    try {
      recognition.start();
    } catch {
      keepListening.current = false;
      listening.current = null;
      setError('Не удалось включить общий микрофон.');
      setRequesting(false);
    }
  }

  const ready = round.phase === 'audio-ready';
  const answering = round.phase === 'answering';
  const canRestart = (answering && !startedHere) || round.phase === 'revealed';
  return (
    <>
      <KaraokeGapsDisplay round={round} playbackPosition={playbackPosition} />
      {canRestart && (
        <Button
          disabled={busy}
          onClick={() => {
            playbackAttempt.current = null;
            setStartedHere(false);
            setPlaybackPosition(undefined);
            setDeliveryError(false);
            onRestart(round.karaokeGaps.attempt);
          }}
        >
          Перезапустить караоке
        </Button>
      )}
      {(ready || (answering && startedHere)) && (
        <>
          {round.kind === 'karaoke-substitution' && (
            <p>Пойте строчки с правильными словами.</p>
          )}
          {!micReady && (
            <Button disabled={requesting || busy} onClick={enableMicrophone}>
              {requesting ? 'Подключаем микрофон…' : 'Включить общий микрофон'}
            </Button>
          )}
          {micReady && <p role="status">Общий микрофон включён.</p>}
          {error && <p role="alert">{error}</p>}
          {deliveryError && (
            <p role="alert">Не удалось отправить распознанный текст.</p>
          )}
          <RoundAudio
            src={audioUrl}
            startSeconds={round.karaokeGaps.start}
            endSeconds={round.karaokeGaps.end}
            ready={ready}
            busy={busy || !micReady}
            allowReplay={false}
            playLabel="Начать петь"
            onPlayback={() => {
              playbackAttempt.current = round.karaokeGaps.attempt + 1;
              setStartedHere(true);
              onPlayback();
            }}
            onClipEnd={() => {
              keepListening.current = false;
              listening.current?.stop();
            }}
            onPosition={setPlaybackPosition}
            onSkip={onSkipAudio}
            skipDisabled={busy}
          />
        </>
      )}
    </>
  );
}
