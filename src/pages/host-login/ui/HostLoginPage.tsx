import { useState } from 'react';
import type { SubmitEvent } from 'react';
import { request } from '../../../shared/api/request';
import { Button, Field } from '../../../shared/ui';
import styles from './HostLoginPage.module.css';

export function HostLoginPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signIn(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = new FormData(event.currentTarget).get('password');
    setBusy(true);
    setError('');
    try {
      await request('/api/host/login', { body: { password } });
      location.reload();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось войти.');
      setBusy(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby="host-login-title">
      <h1 id="host-login-title">Вход для ведущего</h1>
      <form className={styles.form} method="post" onSubmit={signIn}>
        <Field
          id="host-password"
          name="password"
          label="Пароль ведущего"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
        />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? 'Входим…' : 'Войти'}
        </Button>
      </form>
      <a href="/join">Присоединиться к игре</a>
    </section>
  );
}
