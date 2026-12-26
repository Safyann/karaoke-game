import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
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
  abort(): void;
}

const speechWindow = window as Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};
const SpeechRecognition =
  speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;

export function VoiceAnswer({
  busy,
  singing = false,
  onAnswer,
}: {
  busy: boolean;
  singing?: boolean;
  onAnswer: (answer: string) => void;
}) {
  const [useDictation, setUseDictation] = useState(
    !window.isSecureContext || !SpeechRecognition,
  );
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [status, setStatus] = useState('');
  const active = useRef<Recognition | null>(null);
  const maxLength = singing ? maxSungAnswerLength : 80;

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
    if (!SpeechRecognition || active.current) return;
    const listening = new SpeechRecognition();
    active.current = listening;
    let heardWord = false;
    let dictationNeeded = false;
    listening.lang = 'ru-RU';
    listening.onresult = (event) => {
      if (active.current !== listening) return;
      const text = event.results[event.resultIndex][0].transcript
        .trim()
        .slice(0, maxLength);
      heardWord = Boolean(text);
      setTranscript(text);
      setStatus(text ? `Распознано: ${text}` : 'Скажи слово ещё раз.');
    };
    listening.onerror = ({ error }) => {
      if (active.current !== listening) return;
      dictationNeeded = [
        'not-allowed',
        'service-not-allowed',
        'audio-capture',
        'network',
      ].includes(error);
      if (dictationNeeded) switchToDictation();
      else setStatus('Слово не распознано. Попробуй ещё раз.');
    };
    listening.onend = () => {
      if (active.current !== listening) return;
      active.current = null;
      setIsListening(false);
      if (!heardWord && !dictationNeeded)
        setStatus('Слово не распознано. Попробуй ещё раз.');
    };
    setTranscript('');
    try {
      listening.start();
      setIsListening(true);
      setStatus('Слушаю…');
    } catch {
      active.current = null;
      switchToDictation();
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && !isListening && transcript.trim()) onAnswer(transcript.trim());
  }

  return (
    <form className={styles.form} onSubmit={confirm}>
      {useDictation ? (
        <>
          <p>
            Коснись поля, нажми микрофон на клавиатуре и{' '}
            {singing
              ? 'пропой строку с недостающим словом.'
              : 'произнеси ответ.'}
          </p>
          <Field
            id="spoken-answer"
            label="Ответ с клавиатурного микрофона"
            value={transcript}
            onChange={(event) => setTranscript(event.currentTarget.value)}
            maxLength={maxLength}
            autoComplete="off"
            spellCheck={false}
            disabled={busy}
            placeholder="Нажми микрофон на клавиатуре"
          />
        </>
      ) : (
        <Button onClick={startListening} disabled={busy || isListening}>
          {singing ? 'Петь в микрофон' : 'Сказать ответ'}
        </Button>
      )}
      {status && <p role="status">{status}</p>}
      <Button
        type="submit"
        disabled={busy || isListening || !transcript.trim()}
      >
        Отправить ответ
      </Button>
    </form>
  );
}
