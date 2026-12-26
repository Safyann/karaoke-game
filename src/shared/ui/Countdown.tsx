import { useEffect, useState } from 'react';

export function Countdown({ deadline, id }: { deadline: number; id: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return (
    <strong id={id} role="timer" aria-label="Осталось времени">
      0:{String(seconds).padStart(2, '0')}
    </strong>
  );
}
