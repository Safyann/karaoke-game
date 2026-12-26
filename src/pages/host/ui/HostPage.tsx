import { useCallback, useEffect, useState } from 'react';
import { maxRoomPlayers } from '../../../../shared/game/teams';
import {
  advanceRound,
  chooseTeamCount,
  chooseTheme,
  controlRoundAudio,
  createRoom,
  loadHost,
  readHostRoom,
  useRoomSync,
} from '../../../entities/room';
import type { GameTheme, HostRoom, HostSettings } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import { HostVoiceRound } from '../../../widgets/voice-round';
import { RoomRoster } from '../../../widgets/room-roster';
import styles from './HostPage.module.css';

function Invite({ code, settings }: { code: string; settings: HostSettings }) {
  const [address, setAddress] = useState(settings.preferredAddress ?? '');
  const [failedAddress, setFailedAddress] = useState('');
  const url = `${settings.protocol}://${address}:${settings.port}/join`;
  return (
    <section className={styles.invite} aria-labelledby="invite-title">
      <div className={styles.details}>
        <h2 id="invite-title">Подключение</h2>
        <p>Отсканируйте QR-код камерой телефона.</p>
        <div className={styles.code}>
          <span>Код комнаты</span>
          <strong id="room-code">{code}</strong>
        </div>
        {address ? (
          <p>
            Для ручного входа откройте <a href={url}>{url}</a>.
          </p>
        ) : (
          <p>Подключите компьютер к Wi-Fi и перезагрузите страницу.</p>
        )}
        {settings.networkAddresses.length > 1 && (
          <label className={styles.network}>
            Сетевой адрес
            <select
              value={address}
              onChange={(event) => {
                setFailedAddress('');
                setAddress(event.currentTarget.value);
              }}
            >
              {settings.networkAddresses.map((network) => (
                <option key={network.address} value={network.address}>
                  {network.name} · {network.address}
                </option>
              ))}
            </select>
          </label>
        )}
        {failedAddress && (
          <p role="status">
            QR-код недоступен. Используйте адрес и код комнаты.
          </p>
        )}
      </div>
      {address && failedAddress !== address && (
        <img
          id="qr"
          className={styles.qr}
          alt="QR-код для входа в комнату"
          width="512"
          height="512"
          src={`/api/rooms/${code}/qr?address=${encodeURIComponent(address)}`}
          onError={() => setFailedAddress(address)}
        />
      )}
    </section>
  );
}

function ThemePicker({
  themes,
  value,
  disabled,
  onSelect,
}: {
  themes: GameTheme[];
  value: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const categories = new Map<string, GameTheme[]>();
  for (const theme of themes) {
    categories.set(theme.category, [
      ...(categories.get(theme.category) ?? []),
      theme,
    ]);
  }
  return (
    <label className={styles.network}>
      Тематическая игра
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onSelect(event.currentTarget.value)}
      >
        {[...categories].map(([category, games]) => (
          <optgroup key={category} label={category}>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function Lobby({
  initialRoom,
  settings,
}: {
  initialRoom: HostRoom;
  settings: HostSettings;
}) {
  const { code } = initialRoom;
  const read = useCallback(
    (signal: AbortSignal) => readHostRoom(code, signal),
    [code],
  );
  const { snapshot, connectionError, actionError, busy, mutate } = useRoomSync(
    initialRoom,
    read,
  );
  const room = snapshot ?? initialRoom;
  const advance = () => {
    void mutate(() => advanceRound(code, room.round));
  };
  const selectTheme = (id: string) => {
    void mutate(() => chooseTheme(code, id));
  };
  const theme = settings.themes.find(({ id }) => id === room.themeId);
  const picker = (
    <ThemePicker
      themes={settings.themes}
      value={room.themeId}
      disabled={busy}
      onSelect={selectTheme}
    />
  );
  return (
    <div className={styles.lobby}>
      {room.round.phase === 'waiting' ? (
        <>
          <div className={styles.intro}>
            <h1>
              Игровая
              <br />
              комната
            </h1>
            <p>Подключите телефоны и компьютер к одной Wi-Fi-сети.</p>
            {picker}
            <label className={styles.network}>
              Количество команд
              <select
                value={room.teamCount}
                disabled={busy}
                onChange={(event) => {
                  const teamCount = Number(event.currentTarget.value);
                  void mutate(() => chooseTeamCount(code, teamCount));
                }}
              >
                <option value={0}>Каждый за себя</option>
                {Array.from({ length: maxRoomPlayers }, (_, index) => (
                  <option key={index + 1} value={index + 1}>
                    {index + 1}
                  </option>
                ))}
              </select>
            </label>
            <Button
              onClick={advance}
              disabled={
                busy || room.players.length < Math.max(1, room.teamCount)
              }
            >
              Начать раунд
            </Button>
          </div>
          <Invite code={code} settings={settings} />
        </>
      ) : (
        <div className={styles.stage}>
          <HostVoiceRound
            round={room.round}
            audioUrl={room.audioUrl}
            audioStartSeconds={room.audioStartSeconds}
            audioEndSeconds={room.audioEndSeconds}
            themeTitle={theme?.title}
            busy={busy}
            onAdvance={advance}
            onPlayback={(step) =>
              void mutate(() =>
                controlRoundAudio(code, room.round, 'play-audio', step),
              )
            }
            onSkipAudio={() =>
              void mutate(() =>
                controlRoundAudio(code, room.round, 'skip-audio'),
              )
            }
          />
        </div>
      )}
      <div className={styles.stage}>
        <RoomRoster
          players={room.players}
          phase={room.round.phase}
          roundEnd={room.round.roundEnd}
        />
      </div>
      {room.round.phase === 'finished' && (
        <div className={styles.intro}>
          {picker}
          <Button disabled={busy} onClick={() => selectTheme(room.themeId)}>
            Сыграть ещё раз
          </Button>
        </div>
      )}
      {(actionError || connectionError) && (
        <p className={styles.stage} role="status">
          {connectionError || actionError}
        </p>
      )}
    </div>
  );
}

export function HostPage() {
  const [settings, setSettings] = useState<HostSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void loadHost(controller.signal).then(setSettings, (failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, []);

  async function create(presetId?: string) {
    if (!settings || busy) return;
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

  if (settings?.room)
    return <Lobby initialRoom={settings.room} settings={settings} />;
  return (
    <section className={styles.intro}>
      <h1>
        Соберите
        <br />
        комнату
      </h1>
      <p>Откройте QR-код на общем экране. Игроки войдут с телефонов.</p>
      <Button onClick={() => void create()} disabled={!settings || busy}>
        Создать комнату
      </Button>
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
                  Раундов — {preset.roundCount}. Заданий —{' '}
                  {preset.questionCount}. Время на ответ —{' '}
                  {preset.durationSeconds} с.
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
