import { useEffect, useState } from 'react';
import { createRoom, loadHost } from '../../../entities/room';
import type { HostSettings } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import styles from './HostPage.module.css';
import { Lobby } from './Lobby';

export function HostPage() {
  const [settings, setSettings] = useState<HostSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadHost(controller.signal).then(setSettings, (failure: Error) => {
      if (!controller.signal.aborted) {
        setError(failure.message);
      }
    });
    return () => controller.abort();
  }, []);

  async function create(presetId?: string) {
    if (!settings || busy) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      const room = await createRoom(presetId);
      setSettings({ ...settings, room });
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (settings?.room) {
    return (
      <Lobby
        initialRoom={settings.room}
        settings={settings}
        onClosed={() => setSettings({ ...settings, room: null })}
      />
    );
  }
  return (
    <section className={styles.home}>
      <header className={styles.homeHeader}>
        <h1>Новая игра</h1>
        <Button onClick={() => void create()} disabled={!settings || busy}>
          Создать комнату
        </Button>
      </header>
      {(error || busy || !settings) && (
        <p role="status">
          {error || (busy ? 'Создаём комнату…' : 'Подключаемся…')}
        </p>
      )}
      {settings?.presets?.length ? (
        <section className={styles.presets} aria-labelledby="presets-title">
          <h2 id="presets-title">Готовые сценарии</h2>
          {settings.presets.every(({ hasAudio }) => !hasAudio) && (
            <p>
              Добавьте треки или отрывки в <a href="/library">фонотеку</a>,
              чтобы сыграть финал «Угадай по вступлению».
            </p>
          )}
          <ul className={styles.presetList} role="list">
            {settings.presets.map((preset) => (
              <li key={preset.id}>
                <h3>{preset.title}</h3>
                <p>
                  {Math.round(
                    (preset.questionCount * preset.durationSeconds) / 60,
                  )}{' '}
                  мин · {preset.roundCount} раундов · {preset.questionCount}{' '}
                  заданий · {preset.durationSeconds} с на ответ
                </p>
                <Button
                  onClick={() => void create(preset.id)}
                  disabled={busy}
                  aria-label={`Запустить «${preset.title}»`}
                >
                  Запустить
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
