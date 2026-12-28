import { useEffect, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import { maxSungAnswerLength } from '../../../../shared/game/game-limits';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceAnswer.module.css';

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface Recognition {
  lang: string;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type MicrophonePhase = 'idle' | 'listening' | 'finishing';

const speechWindow = window as Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const SpeechRecognition =
  speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

export function VoiceAnswer({
  busy,
  singing = false,
  showKeyboardInput = false,
  maxLength = singing ? maxSungAnswerLength : 80,
  onAnswer,
}: {
  busy: boolean;
  singing?: boolean;
  showKeyboardInput?: boolean;
  maxLength?: number;
  onAnswer: (answer: string) => void;
}) {
  const [useDictation, setUseDictation] = useState(
    !window.isSecureContext || !SpeechRecognition,
  );
  const [microphonePhase, setMicrophonePhase] =
    useState<MicrophonePhase>('idle');
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('');
  const active = useRef<Recognition | null>(null);
  const dictationInput = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      const listening = active.current;
      active.current = null;
      listening?.abort();
    },
    [],
  );

  function switchToDictation() {
    setUseDictation(true);
    setStatus('Микрофон сайта недоступен. Используй диктовку на клавиатуре.');
  }

  function startListening() {
    if (!SpeechRecognition || active.current) {
      return;
    }
    const listening = new SpeechRecognition();
    active.current = listening;
    let heardWord = false;
    let dictationNeeded = false;
    listening.lang = 'ru-RU';
    listening.onresult = (event) => {
      if (active.current !== listening) {
        return;
      }
      const text = event.results[event.resultIndex][0].transcript
        .trim()
        .slice(0, maxLength);
      heardWord = Boolean(text);
      setTranscript(text);
      setStatus(text ? `Распознано: ${text}` : 'Скажи слово ещё раз.');
    };
    listening.onerror = ({ error }) => {
      if (active.current !== listening) {
        return;
      }
      dictationNeeded = [
        'not-allowed',
        'service-not-allowed',
        'audio-capture',
        'network',
      ].includes(error);
      if (dictationNeeded) {
        switchToDictation();
      } else {
        setStatus('Слово не распознано. Попробуй ещё раз.');
      }
    };
    listening.onend = () => {
      if (active.current !== listening) {
        return;
      }
      active.current = null;
      setMicrophonePhase('idle');
      if (!heardWord && !dictationNeeded) {
        setStatus('Слово не распознано. Попробуй ещё раз.');
      }
    };
    setTranscript('');
    try {
      listening.start();
      setMicrophonePhase('listening');
      setStatus('Слушаю…');
    } catch {
      active.current = null;
      switchToDictation();
    }
  }

  function useMicrophone() {
    if (useDictation) {
      dictationInput.current?.focus();
      return;
    }
    if (microphonePhase === 'listening' && active.current) {
      setMicrophonePhase('finishing');
      setStatus('Распознаю ответ…');
      active.current.stop();
      return;
    }
    startListening();
  }

  function confirm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && microphonePhase === 'idle' && transcript.trim()) {
      onAnswer(transcript.trim());
    }
  }

  let microphoneLabel = useDictation
    ? 'Микрофон клавиатуры'
    : 'Включить микрофон';
  if (microphonePhase === 'listening') {
    microphoneLabel = 'Завершить запись';
  }
  if (microphonePhase === 'finishing') {
    microphoneLabel = 'Распознаю ответ…';
  }

  return (
    <form className={styles.form} onSubmit={confirm}>
      <Button
        onClick={useMicrophone}
        disabled={busy || microphonePhase === 'finishing'}
        data-listening={microphonePhase === 'listening'}
      >
        <span className={styles.microphoneLabel}>
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
            focusable="false"
          >
            <rect x="9" y="2" width="6" height="13" rx="3" />
            <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M9 22h6" />
          </svg>
          {microphoneLabel}
        </span>
      </Button>
      {useDictation && !showKeyboardInput && (
        <p>
          Коснись поля, нажми микрофон на клавиатуре и{' '}
          {singing ? 'пропой строку с недостающим словом.' : 'произнеси ответ.'}
        </p>
      )}
      {(useDictation || showKeyboardInput) && (
        <Field
          id="spoken-answer"
          ref={dictationInput}
          label={
            showKeyboardInput
              ? 'Название песни'
              : 'Ответ с клавиатурного микрофона'
          }
          value={transcript}
          onChange={(event) => setTranscript(event.currentTarget.value)}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
          disabled={busy || (showKeyboardInput && microphonePhase !== 'idle')}
          placeholder={
            showKeyboardInput ? undefined : 'Нажми микрофон на клавиатуре'
          }
        />
      )}
      {status && <p role="status">{status}</p>}
      <Button
        type="submit"
        disabled={busy || microphonePhase !== 'idle' || !transcript.trim()}
      >
        Отправить ответ
      </Button>
    </form>
  );
}
