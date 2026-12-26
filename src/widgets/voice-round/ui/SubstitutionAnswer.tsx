import { useState } from 'react';
import { VoiceAnswer } from '../../../features/voice-answer';
import { WordLine } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

interface SubstitutionAnswerProps {
  line: string;
  busy: boolean;
  onAnswer: (answer: string, selectedWord: number) => void;
}

export function SubstitutionAnswer({
  line,
  busy,
  onAnswer,
}: SubstitutionAnswerProps) {
  const [selected, setSelected] = useState<number>();
  return (
    <>
      <p>Нажми на подменённое слово, затем произнеси правильное.</p>
      <p className={styles.phoneLine}>
        <WordLine
          line={line}
          selected={selected}
          onSelect={setSelected}
          disabled={busy}
        />
      </p>
      {selected !== undefined && (
        <>
          <VoiceAnswer
            busy={busy}
            onAnswer={(answer) => onAnswer(answer, selected)}
          />
          <button
            className={styles.skip}
            type="button"
            disabled={busy}
            onClick={() => onAnswer('', selected)}
          >
            Отправить только выбранное слово
          </button>
        </>
      )}
    </>
  );
}
