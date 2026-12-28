import { useState } from 'react';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

export function WagerForm({
  available,
  busy,
  onStake,
}: {
  available: number;
  busy: boolean;
  onStake: (stake: number) => void;
}) {
  const [stake, setStake] = useState('0');
  return (
    <form
      className={styles.answerChoices}
      onSubmit={(event) => {
        event.preventDefault();
        const value = Number(stake);
        if (
          stake &&
          Number.isSafeInteger(value) &&
          value >= 0 &&
          value <= available &&
          !busy
        ) {
          onStake(value);
        }
      }}
    >
      <Field
        id="final-stake"
        label="Ставка в баллах"
        type="number"
        min={0}
        max={available}
        step={1}
        required
        value={stake}
        onChange={(event) => setStake(event.currentTarget.value)}
      />
      <Button type="submit" disabled={busy}>
        Подтвердить ставку
      </Button>
    </form>
  );
}
