import type { Round } from '../../../entities/room';
import { RecordingTitle } from './RecordingTitle';

export function RelayStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { relay } = round;
  if (!relay || round.phase === 'finished') {
    return null;
  }
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue = `Сначала поёт ${relay.singers[0]}, затем — ${relay.singers[1]}.`;
  } else if (round.phase === 'answering') {
    cue = `Сейчас поёт ${relay.singers[relay.active]}.`;
    if (phone && relay.yourTurn === relay.active) {
      cue = 'Твой ход. Пой под запись!';
    }
    if (phone && relay.yourTurn === 1 && relay.active === 0) {
      cue = 'Твой ход следующий. Приготовься!';
    }
    if (!phone && relay.active === 0) {
      cue += ` Следом поёт ${relay.singers[1]}.`;
    }
  } else {
    cue =
      relay.awarded === undefined
        ? 'Фрагмент закончился. Ведущий оценивает эстафету.'
        : relay.awarded
          ? 'Эстафета засчитана. Каждый певший получил 1 балл.'
          : 'Эстафета завершилась без баллов.';
  }
  return (
    <div>
      <RecordingTitle title={relay.song} />
      {relay.artist && <p>{relay.artist}</p>}
      <p role="status">{cue}</p>
    </div>
  );
}
