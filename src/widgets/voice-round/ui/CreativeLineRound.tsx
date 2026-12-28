import { useState } from 'react';
import { maxCreativeLineLength } from '../../../../shared/game/creative-line';
import type { Round } from '../../../entities/room';
import { Button, Field } from '../../../shared/ui';
import styles from './VoiceRound.module.css';

type CreativeLineControls = {
  busy: boolean;
  onWrite: (text: string) => void;
  onVote: (index: number) => void;
};

function LineForm({
  onWrite,
  busy,
}: Pick<CreativeLineControls, 'onWrite' | 'busy'>) {
  const [text, setText] = useState('');
  return (
    <form
      className={styles.answerChoices}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim() && !busy) onWrite(text.trim());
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

export function CreativeLineRound({
  round,
  controls,
}: {
  round: Round;
  controls?: CreativeLineControls;
}) {
  const creative = round.creativeLine;
  if (!creative || !('line' in round)) return null;
  const { ballot } = creative;
  const canAct =
    controls &&
    round.phase === 'answering' &&
    round.eligible &&
    !round.submitted
      ? controls
      : undefined;
  let cue = '';
  if (round.phase === 'audio-ready')
    cue = 'Послушайте фрагмент для вдохновения.';
  if (round.phase === 'answering') {
    cue = ballot
      ? 'Какая строчка понравилась больше всего?'
      : 'Придумайте одну новую строку на эту тему.';
    if (controls && round.submitted)
      cue = ballot ? 'Твой голос принят.' : 'Твоя строчка принята.';
    if (controls && !round.eligible)
      cue = 'Ты сможешь принять участие в следующем задании.';
  }
  if (round.phase === 'revealed') {
    if ((ballot?.length ?? 0) < 2)
      cue = 'Для голосования нужно хотя бы две строчки.';
    else if (!ballot?.some(({ result }) => result?.winner))
      cue = 'Голосов не было.';
    else
      cue = 'Авторы строчек с наибольшим числом голосов получают по 1 баллу.';
  }
  return (
    <div>
      <p>
        <strong>{creative.song}</strong>
        {creative.artist && <> · {creative.artist}</>}
      </p>
      <p className={styles.songText}>{round.line}</p>
      {cue && <p role="status">{cue}</p>}
      {canAct && !ballot && (
        <LineForm busy={canAct.busy} onWrite={canAct.onWrite} />
      )}
      {ballot?.length ? (
        <ol className={styles.lineBallot}>
          {ballot.map(({ text, own, result }, index) => (
            <li key={index}>
              {canAct && !own ? (
                <Button
                  disabled={canAct.busy}
                  onClick={() => canAct.onVote(index)}
                >
                  {text}
                </Button>
              ) : (
                <span>
                  {text}
                  {own && !result && ' (твоя строчка)'}
                </span>
              )}
              {result && (
                <p>
                  {result.author} · Голосов {result.votes}
                  {result.winner && ' · +1 балл'}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}
