import { useCallback, useEffect, useState } from 'react';
import { maxRoomPlayers } from '../../../../shared/game/teams';
import { usesLivePerformer } from '../../../../shared/game/question-kind';
import { roomInviteUrl } from '../../../../shared/game/room-invite';
import {
  advanceRound,
  chooseTeamCount,
  chooseTheme,
  controlRoundAudio,
  createRoom,
  loadHost,
  readHostRoom,
  scorePerformance,
  reviewBlitz,
  useRoomSync,
} from '../../../entities/room';
import type { GameTheme, HostRoom, HostSettings } from '../../../entities/room';
import { Button } from '../../../shared/ui';
import { HostVoiceRound } from '../../../widgets/voice-round';
import { RoomRoster } from '../../../widgets/room-roster';
import styles from './HostPage.module.css';

function Invite({ code, settings }: { code: string; settings: HostSettings }) {
  const [address, setAddress] = useState(settings.preferredAddress ?? '');
  const [failed, setFailed] = useState(false);
  const origin =
    settings.publicOrigin ||
    (address && `${settings.protocol}://${address}:${settings.port}`);
  const url = origin && roomInviteUrl(origin, code);
  const qrPath = `/api/rooms/${code}/qr`;
  const qrUrl = settings.publicOrigin
    ? qrPath
    : `${qrPath}?address=${encodeURIComponent(address)}`;
  return (
    <section className={styles.invite} aria-labelledby="invite-title">
      <div className={styles.details}>
        <h2 id="invite-title">Вход с телефона</h2>
        <div className={styles.code}>
          <span>Код комнаты</span>
          <strong id="room-code">{code}</strong>
        </div>
        {url ? (
          <p>
            <a href={url}>{url}</a>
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
                setFailed(false);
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
        {failed && (
          <p role="status">
            QR-код недоступен. Используйте адрес и код комнаты.
          </p>
        )}
      </div>
      {url && !failed && (
        <img
          id="qr"
          className={styles.qr}
          alt="QR-код для входа в комнату"
          width="512"
          height="512"
          src={qrUrl}
          onError={() => setFailed(true)}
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
  const isRelay = room.round.kind === 'karaoke-relay';
  const needsHallAudience =
    room.round.hallNeedsAudience && room.players.length < 2;
  const needsAuctionEntrants =
    room.round.kind === 'seconds-auction' &&
    (room.teamCount === 1 || room.players.length < 2);
  const needsRelaySingers =
    isRelay && room.players.length < 2 * Math.max(1, room.teamCount);
  const needsSecondPlayer =
    (usesLivePerformer(room.round.kind) ||
      room.round.kind === 'sing-emotion' ||
      room.round.kind === 'creative-line') &&
    room.players.length < 2;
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
            <h1>Игровая комната</h1>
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
            {needsHallAudience && (
              <p>Для опроса зала нужны хотя бы два игрока.</p>
            )}
            {needsAuctionEntrants && (
              <p>
                Для аукциона нужны две команды или хотя бы два игрока в личном
                зачёте.
              </p>
            )}
            {needsRelaySingers && (
              <p>
                {room.teamCount
                  ? 'Для эстафеты в каждой команде нужны хотя бы два игрока.'
                  : 'Для эстафеты нужны хотя бы два игрока.'}
              </p>
            )}
            {needsSecondPlayer && (
              <p>
                {room.round.kind === 'hum-song'
                  ? 'Для раунда «Напой без слов» нужны хотя бы два игрока.'
                  : room.round.kind === 'sing-emotion'
                    ? 'Для раунда «Спой с эмоцией» нужны исполнитель и хотя бы один зритель.'
                    : room.round.kind === 'creative-line'
                      ? 'Для этого раунда нужны хотя бы два автора.'
                      : 'Для пантомимы нужны хотя бы два игрока.'}
              </p>
            )}
            {room.players.length === 0 &&
              !needsRelaySingers &&
              !needsAuctionEntrants &&
              !needsHallAudience &&
              !needsSecondPlayer && (
                <p>
                  Ждём игроков. Телефоны и компьютер должны быть в одной
                  Wi-Fi-сети.
                </p>
              )}
            <Button
              onClick={advance}
              disabled={
                busy ||
                needsSecondPlayer ||
                needsRelaySingers ||
                needsAuctionEntrants ||
                needsHallAudience ||
                room.players.length < Math.max(1, room.teamCount)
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
            onBlitzReview={(responseId, accepted) =>
              void mutate(() =>
                reviewBlitz(code, room.round, responseId, accepted),
              )
            }
            onScorePerformance={(awarded) =>
              void mutate(() => scorePerformance(code, room.round, awarded))
            }
            onPlayback={(step) =>
              void mutate(() =>
                controlRoundAudio(code, room.round, 'play-audio', step),
              )
            }
            onSkipAudio={() =>
              void mutate(() =>
                controlRoundAudio(
                  code,
                  room.round,
                  'skip-audio',
                  room.round.bingo?.draw ??
                    room.round.auction?.current?.attempt,
                ),
              )
            }
          />
        </div>
      )}
      {(room.round.phase === 'waiting' ||
        room.round.phase === 'finished' ||
        (room.round.phase === 'revealed' &&
          room.round.roundEnd &&
          !room.round.blitz?.pending)) && (
        <div className={styles.stage}>
          <RoomRoster
            players={room.players}
            phase={room.round.phase}
            roundEnd={room.round.roundEnd}
          />
        </div>
      )}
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
                  {preset.roundCount} раундов · {preset.questionCount} заданий ·{' '}
                  {preset.durationSeconds} с на ответ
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
