import { useEffect, useRef, useState } from 'react';

export function useRoomSync<T>(
  initial: T | null,
  read: (signal: AbortSignal) => Promise<T>,
) {
  const [snapshot, setSnapshot] = useState(initial);
  const [connectionError, setConnectionError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const revision = useRef(0);
  const mutationPending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const requestRevision = revision.current;
      try {
        if (!mutationPending.current) {
          const next = await read(controller.signal);
          if (
            !controller.signal.aborted &&
            revision.current === requestRevision
          ) {
            setSnapshot(next);
            setConnectionError('');
          }
        }
      } catch (error) {
        if (
          !controller.signal.aborted &&
          revision.current === requestRevision
        ) {
          setConnectionError((error as Error).message);
        }
      }
      if (!controller.signal.aborted) {
        timer = setTimeout(poll, 750);
      }
    }
    void poll();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [read]);

  async function mutate(action: () => Promise<T>) {
    if (mutationPending.current) {
      return false;
    }
    mutationPending.current = true;
    revision.current += 1;
    setBusy(true);
    setActionError('');
    try {
      setSnapshot(await action());
      return true;
    } catch (error) {
      setActionError((error as Error).message);
      return false;
    } finally {
      mutationPending.current = false;
      setBusy(false);
    }
  }

  return { snapshot, connectionError, actionError, busy, mutate };
}
