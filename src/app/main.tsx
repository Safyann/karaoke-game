import { createRoot } from 'react-dom/client';
import { HostPage } from '../pages/host';
import { EditorPage } from '../pages/editor';
import { LibraryPage } from '../pages/library';
import { PlayerPage } from '../pages/player';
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
      <span className={styles.meter} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span>Караоке</span>
      {(isHost || isLibrary || isEditor) && (
        <nav className={styles.navLink} aria-label="Меню ведущего">
          {!isHost && <a href="/">Комната</a>}
          {!isLibrary && <a href="/library">Фонотека</a>}
          {!isEditor && <a href="/editor">Редактор игр</a>}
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
