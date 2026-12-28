import type { Round } from '../../../entities/room';
import { RecordingTitle } from './RecordingTitle';

export function FreezeStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { freeze } = round;
  if (!freeze || round.phase === 'finished') {
    return null;
  }
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue =
      phone && freeze.isSinger
        ? 'Твой ход. Начинай петь со звуком.'
        : `Поёт ${freeze.singer}.`;
  } else if (round.phase === 'answering') {
    if (freeze.stage === 'silent') {
      cue = 'Продолжай про себя.';
    } else if (freeze.stage === 'resume') {
      cue = 'Звук вернулся. Подхвати песню!';
    } else {
      cue = 'Пой под запись.';
    }
    if (phone && !freeze.isSinger) {
      cue = `Сейчас выступает ${freeze.singer}.`;
    }
  } else if (freeze.awarded === undefined) {
    cue = 'Ведущий оценивает, удалось ли попасть в нужное место.';
  } else {
    cue = freeze.awarded
      ? `${freeze.singer} получает 1 балл.`
      : 'Баллов за выступление нет.';
  }
  return (
    <div>
      <RecordingTitle title={freeze.song} />
      {freeze.artist && <p>{freeze.artist}</p>}
      <p role="status">{cue}</p>
      {round.phase === 'audio-ready' && (!phone || freeze.isSinger) && (
        <p>{round.line}</p>
      )}
    </div>
  );
}
