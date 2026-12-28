import { useState } from 'react';
import { roomInviteUrl } from '../../../../shared/game/room-invite';
import type { HostSettings } from '../../../entities/room';
import styles from './HostPage.module.css';

export function Invite({
  code,
  settings,
}: {
  code: string;
  settings: HostSettings;
}) {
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
