import { createRoot } from 'react-dom/client';
import { HostPage } from '../pages/host';
import { HostLoginPage } from '../pages/host-login';
import { EditorPage } from '../pages/editor';
import { LibraryPage } from '../pages/library';
import { PlayerPage } from '../pages/player';
import logoUrl from './karaoke-logo.png?no-inline';
import './globals.css';
import styles from './App.module.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Не найден контейнер приложения.');
}
const { page, canSignOut, publicGame, maxSongUploadBytes } = root.dataset;
const isLibrary = page === 'library';
const isEditor = page === 'editor';
const isHost = page === 'host';

createRoot(root).render(
  <div className={styles.shell}>
    <header className={styles.masthead}>
      <span className={styles.brand}>
        <img src={logoUrl} alt="" width="28" height="28" />
        Караоке
      </span>
      {(isHost || isLibrary || isEditor) && (
        <nav className={styles.navLink} aria-label="Меню ведущего">
          <a href="/" aria-current={isHost ? 'page' : undefined}>
            Комната
          </a>
          <a href="/library" aria-current={isLibrary ? 'page' : undefined}>
            Фонотека
          </a>
          <a href="/editor" aria-current={isEditor ? 'page' : undefined}>
            Редактор игр
          </a>
          {canSignOut !== undefined && (
            <form method="post" action="/api/host/logout">
              <button type="submit">Выйти</button>
            </form>
          )}
        </nav>
      )}
    </header>
    <main className={styles.main}>
      {isLibrary && <LibraryPage maxUpload={Number(maxSongUploadBytes)} />}
      {isEditor && <EditorPage />}
      {isHost && <HostPage />}
      {page === 'login' && <HostLoginPage />}
      {page === 'join' && <PlayerPage publicGame={publicGame !== undefined} />}
    </main>
  </div>,
);
