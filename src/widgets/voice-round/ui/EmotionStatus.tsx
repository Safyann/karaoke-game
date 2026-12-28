import type { Round } from '../../../entities/room';
import { RecordingTitle } from './RecordingTitle';

export function EmotionStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { emotion } = round;
  if (!emotion || !('line' in round)) {
    return null;
  }
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue =
      phone && emotion.isSinger
        ? 'Твой ход. Спой припев в заданной манере.'
        : `Поёт ${emotion.singer}. После выступления зрители голосуют.`;
  } else if (round.phase === 'answering') {
    if (!phone) {
      cue = 'Зал голосует за выступление.';
    } else if (emotion.isSinger) {
      cue = 'Дождись результатов голосования.';
    } else if (round.submitted) {
      cue = 'Твой голос принят.';
    } else if (!round.eligible) {
      cue = 'Ты сможешь проголосовать в следующем задании.';
    } else {
      cue = 'Удалось передать заданную эмоцию?';
    }
  } else {
    const { positive = 0, negative = 0 } = emotion.votes ?? {};
    cue =
      positive > negative
        ? `${emotion.singer} получает 1 балл.`
        : 'Баллов за выступление нет.';
  }
  return (
    <div>
      <RecordingTitle title={emotion.song} />
      {emotion.artist && <p>{emotion.artist}</p>}
      <p>
        <strong>{round.line}</strong>
      </p>
      <p role="status">{cue}</p>
      {emotion.votes && (
        <p>
          «Удалось» — {emotion.votes.positive}, «Не удалось» —{' '}
          {emotion.votes.negative}.
        </p>
      )}
    </div>
  );
}
