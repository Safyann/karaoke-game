import { useState } from 'react';
import { maxCreativeLineLength } from '../../../../shared/game/creative-line';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';
import type { CreativeLineControls } from './CreativeLineRound';

export function LineForm({
  onWrite,
  busy,
}: Pick<CreativeLineControls, 'onWrite' | 'busy'>) {
  const [text, setText] = useState('');
  return (
    <form
      className={styles.answerChoices}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !busy) {
          onWrite(text.trim());
        }
      }}
    >
      <Field
        id="creative-line"
        label="Твоя строчка"
        value={text}
        maxLength={maxCreativeLineLength}
        required
        onChange={(event) => setText(event.currentTarget.value)}
      />
      <Button type="submit" disabled={!text.trim() || busy}>
        Отправить строчку
      </Button>
    </form>
  );
}
