import type { Round } from '../../../entities/room';
import { Countdown } from '../../../shared/ui';

export function RoundTimer({
  round,
  id,
}: {
  round: Extract<Round, { phase: 'answering' }>;
  id: string;
}) {
  if (!round.relay) {
    return <Countdown id={id} deadline={round.localDeadline} />;
  }
  const handoff = round.relay.active === 0 ? round.relay.handoffAt : undefined;
  const deadline =
    handoff === undefined
      ? round.localDeadline
      : round.localDeadline - (round.deadline - handoff);
  return (
    <div>
      <span>{handoff === undefined ? 'До конца' : 'До передачи хода'} </span>
      <Countdown id={id} deadline={deadline} />
    </div>
  );
}
