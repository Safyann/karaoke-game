import type { Round } from '../../../entities/room';

export function AnswerCount({
  round,
}: {
  round: Extract<Round, { phase: 'answering' }>;
}) {
  if (round.creativeLine) {
    return (
      <p aria-live="polite">
        {round.creativeLine.ballot ? 'Проголосовали' : 'Написали'}{' '}
        {round.answeredCount} из {round.participantCount}
      </p>
    );
  }
  if (round.kind === 'sing-emotion') {
    return (
      <p aria-live="polite">
        Проголосовали {round.answeredCount} из {round.participantCount}
      </p>
    );
  }
  if (round.wordSearch) {
    if (round.activeTeam) {
      return <p aria-live="polite">Ищет команда {round.activeTeam}</p>;
    }
    return (
      <p aria-live="polite">
        Нашли все песни {round.answeredCount} из {round.participantCount}
      </p>
    );
  }
  if (round.activeTeam) {
    return (
      <p aria-live="polite">
        {round.answeredCount
          ? 'Ответ команды принят.'
          : `Ждём ответ команды ${round.activeTeam}`}
      </p>
    );
  }
  return (
    <p aria-live="polite">
      Ответили {round.answeredCount} из {round.participantCount}
    </p>
  );
}
