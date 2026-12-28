import { usesStagedPerformance } from '../../../../shared/game/question-kind';
import { gameImageUrl } from '../../../entities/game';
import type { Round } from '../../../entities/room';
import { WordLine } from '../../../shared/ui';
import { SongCredits } from './SongCredits';
import styles from './VoiceRound.module.css';

export function RoundPrompt({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  if (
    !('line' in round) ||
    round.creativeLine ||
    round.auction ||
    round.wager?.stage === 'bet' ||
    (round.bingo && round.phase !== 'audio-ready') ||
    usesStagedPerformance(round.kind)
  ) {
    return null;
  }
  if ('songGroup' in round && round.songGroup) {
    return <SongCredits songs={round.songGroup} label="Песни задания" />;
  }
  if (round.phase === 'revealed' && round.timeline) {
    return (
      <ol
        className={styles.timeline}
        role="list"
        aria-label="Хронология релизов"
      >
        {round.timeline.map(({ recording, year }) => (
          <li key={recording}>
            <strong>{year}</strong>
            <span>{recording}</span>
          </li>
        ))}
      </ol>
    );
  }
  if (round.kind === 'word-search' && round.phase === 'revealed') {
    return (
      <div role="status">
        <p>Загаданные песни</p>
        <ul>
          {round.answer.split('\n').map((title) => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (round.kind === 'picture-song' && 'imageId' in round && round.imageId) {
    return (
      <img
        className={phone ? styles.phonePicture : styles.stagePicture}
        src={gameImageUrl(round.imageId)}
        alt={round.line}
      />
    );
  }
  if (round.kind === 'reorder-lines' && round.phase === 'revealed') {
    return (
      <div role="status">
        <p>Правильный порядок</p>
        <ol className={styles.orderLines}>
          {round.answer.split('\n').map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </div>
    );
  }
  const lineStyle = phone ? styles.phoneLine : styles.stageLine;
  const promptStyle = [
    lineStyle,
    round.kind === 'emoji-song' && styles.emoji,
    (round.songSection ||
      round.kind === 'voice-volume' ||
      round.kind === 'song-paraphrase' ||
      round.kind === 'guess-song-line' ||
      round.kind === 'three-clues' ||
      round.kind === 'next-line' ||
      round.kind === 'reorder-lines') &&
      styles.songText,
  ]
    .filter(Boolean)
    .join(' ');
  const line =
    round.kind === 'sing-missing-word' && round.phase === 'revealed'
      ? round.line.replace('___', () => round.answer)
      : round.line;
  return (
    <>
      <p className={promptStyle}>
        {round.kind === 'word-substitution' && round.phase === 'revealed' ? (
          <WordLine line={round.line} highlight={round.wrongWordIndex} />
        ) : (
          line
        )}
      </p>
      {round.phase === 'answering' && round.hint && (
        <p className={styles.hint} role="status">
          {round.kind === 'three-clues' ? 'Вторая подсказка' : 'Подсказка'}:{' '}
          {round.hint}
        </p>
      )}
      {round.phase === 'answering' && round.finalHint && (
        <p className={styles.hint} role="status">
          Третья подсказка: {round.finalHint}
        </p>
      )}
    </>
  );
}
