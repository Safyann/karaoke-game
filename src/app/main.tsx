import { createRoot } from 'react-dom/client';
import { HostPage } from '../pages/host';
import { EditorPage } from '../pages/editor';
import { LibraryPage } from '../pages/library';
import { PlayerPage } from '../pages/player';
import logoUrl from './karaoke-logo.png?no-inline';
import './globals.css';
import styles from './App.module.css';

const isLocal = ['127.0.0.1', 'localhost'].includes(location.hostname);
const isLibrary = isLocal && location.pathname === '/library';
const isEditor = isLocal && location.pathname === '/editor';
const isHost = isLocal && location.pathname === '/';
const root = document.getElementById('root');
if (!root) throw new Error('Не найден контейнер приложения.');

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
        </nav>
      )}
    </header>
    <main className={styles.main}>
      {isLibrary && <LibraryPage />}
      {isEditor && <EditorPage />}
      {isHost && <HostPage />}
      {!isLibrary && !isEditor && !isHost && <PlayerPage />}
    </main>
  </div>,
);
