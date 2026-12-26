import { useEffect, useRef } from 'react';
import { introStages } from '../../../../shared/game/intro-stages';
import { songSectionLabels } from '../../../../shared/game/song-section';
import type { Round } from '../../../entities/room';
import { VoiceAnswer } from '../../../features/voice-answer';
import { VoiceVolume, VoiceVolumeTarget } from '../../../features/voice-volume';
import { Button, Countdown, WordLine } from '../../../shared/ui';
import { RoundAudio } from './RoundAudio';
import { IntroAudio } from './IntroAudio';
import { SubstitutionAnswer } from './SubstitutionAnswer';
import styles from './VoiceRound.module.css';

function roundProgress(round: Round) {
  if ((round.roundCount ?? 0) > 1)
    return `Раунд ${round.roundNumber} из ${round.roundCount} · Задание ${round.roundQuestion} из ${round.roundQuestionCount}`;
  return `Задание ${round.question} из ${round.total}`;
}

function roundTitle(round: Round) {
  if (round.kind === 'intro-song') return 'Угадай по вступлению';
  if (round.kind === 'finish-chorus') return 'Допой припев';
  if (round.kind === 'voice-volume') return 'Голосовой регулятор';
  if (round.kind === 'word-substitution') return 'Слово-подмена';
  if (round.kind === 'sing-missing-word') return 'Пропой пропущенное слово';
  if (round.kind === 'backing-track') return 'Угадай песню по минусовке';
  return round.kind === 'emoji-song'
    ? 'Угадай песню по эмодзи'
    : 'Пропуск в разминке';
}

function RoundPrompt({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  if (!('line' in round)) return null;
  const lineStyle = phone ? styles.phoneLine : styles.stageLine;
  const promptStyle = [
    lineStyle,
    round.kind === 'emoji-song' && styles.emoji,
    (round.songSection || round.kind === 'voice-volume') && styles.songText,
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
          Подсказка: {round.hint}
        </p>
      )}
    </>
  );
}

function answerLabel(round: Extract<Round, { phase: 'revealed' }>) {
  return [round.answer, ...round.alternatives].join(' / ');
}

function AnswerCount({
  round,
}: {
  round: Extract<Round, { phase: 'answering' }>;
}) {
  if (round.activeTeam) {
    return (
      <p aria-live="polite">
        {round.answeredCount
          ? 'Ответ команды принят.'
          : `Ждём ответ команды ${round.activeTeam}`}
      </p>
    );
  }
  return (
    <p aria-live="polite">
      Ответили {round.answeredCount} из {round.participantCount}
    </p>
  );
}

interface HostProps {
  round: Round;
  audioUrl?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  themeTitle?: string;
  busy: boolean;
  onAdvance: () => void;
  onPlayback: (step?: number) => void;
  onSkipAudio: () => void;
}

export function HostVoiceRound({
  round,
  audioUrl,
  audioStartSeconds,
  audioEndSeconds,
  themeTitle,
  busy,
  onAdvance,
  onPlayback,
  onSkipAudio,
}: HostProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isVolume = round.kind === 'voice-volume';
  useEffect(() => {
    if (
      round.phase === 'audio-ready' ||
      round.phase === 'answering' ||
      round.phase === 'finished'
    )
      heading.current?.focus();
  }, [round.phase, round.question]);

  return (
    <section className={styles.stage} aria-labelledby="round-title">
      <header className={styles.heading}>
        <h1 id="round-title" ref={heading} tabIndex={-1}>
          {roundTitle(round)}
        </h1>
        <span>
          {round.phase === 'finished' ? 'Раунд завершён' : roundProgress(round)}
        </span>
      </header>
      {themeTitle && <p>{themeTitle}</p>}
      {round.activeTeam && round.phase !== 'finished' && (
        <p>Ход команды {round.activeTeam}</p>
      )}
      {round.songSection && <h2>{songSectionLabels[round.songSection]}</h2>}
      {isVolume && round.phase === 'audio-ready' && (
        <p>Пусть игроки настроят микрофоны. Затем включите песню.</p>
      )}
      <RoundPrompt round={round} />
      {round.kind === 'intro-song' &&
        (round.phase === 'audio-ready' || round.phase === 'answering') && (
          <IntroAudio
            key={`${round.id}:${round.question}`}
            src={audioUrl}
            step={round.introStep ?? 0}
            ready={round.phase === 'audio-ready'}
            busy={busy}
            onPlayback={onPlayback}
            onSkip={onSkipAudio}
          />
        )}
      {round.kind === 'finish-chorus' && round.phase === 'audio-ready' && (
        <RoundAudio
          key={`${round.id}:${round.question}:clip`}
          src={audioUrl}
          startSeconds={audioStartSeconds}
          endSeconds={audioEndSeconds}
          ready
          busy={busy}
          playLabel="Включить фрагмент"
          onClipEnd={onPlayback}
          onSkip={onSkipAudio}
        />
      )}
      {(round.kind === 'backing-track' ||
        round.kind === 'sing-missing-word' ||
        isVolume) &&
        (round.phase === 'audio-ready' || round.phase === 'answering') && (
          <RoundAudio
            key={`${round.id}:${round.question}`}
            src={audioUrl}
            startSeconds={audioStartSeconds}
            endSeconds={audioEndSeconds}
            ready={round.phase === 'audio-ready'}
            busy={busy}
            playLabel={
              isVolume && round.phase === 'audio-ready'
                ? 'Включить песню'
                : undefined
            }
            onPlayback={onPlayback}
            onSkip={onSkipAudio}
          />
        )}
      {round.phase === 'answering' && (
        <>
          {round.choices && (
            <ol>
              {round.choices.map((choice) => (
                <li key={choice}>{choice}</li>
              ))}
            </ol>
          )}
          <div className={styles.statusBar}>
            <Countdown id="host-timer" deadline={round.localDeadline} />
            {isVolume ? (
              <VoiceVolumeTarget
                deadline={round.localDeadline}
                durationMs={round.volumeDurationMs ?? 0}
              />
            ) : (
              <AnswerCount round={round} />
            )}
          </div>
        </>
      )}
      {round.phase === 'revealed' && (
        <>
          {!isVolume && (
            <p role="status">
              {round.kind === 'word-substitution'
                ? 'Правильное слово'
                : 'Правильный ответ'}
              : {answerLabel(round)}
            </p>
          )}
          {isVolume && (
            <p role="status">
              Фрагмент закончился. Баллы за удержание зоны начислены.
            </p>
          )}
          {round.kind === 'finish-chorus' && audioUrl && (
            <RoundAudio
              key={`${round.id}:${round.question}:continuation`}
              src={audioUrl}
              startSeconds={audioStartSeconds}
              endSeconds={audioEndSeconds}
              ready={false}
              busy={busy}
              playLabel="Включить продолжение"
            />
          )}
          <Button disabled={busy} onClick={onAdvance}>
            {round.question === round.total
              ? 'Показать итоги'
              : round.roundEnd
                ? 'Следующий раунд'
                : 'Следующее задание'}
          </Button>
        </>
      )}
    </section>
  );
}

interface PlayerProps {
  round: Round;
  score: number;
  team?: number;
  busy: boolean;
  onAnswer: (answer: string, selectedWord?: number) => void;
  onVolumeSample: (
    roundId: string,
    question: number,
    level: number,
  ) => Promise<void>;
}

export function PlayerVoiceRound({
  round,
  score,
  team,
  busy,
  onAnswer,
  onVolumeSample,
}: PlayerProps) {
  if (round.phase === 'waiting') return <p>Ждём начала раунда.</p>;
  const choosingWord =
    round.kind === 'word-substitution' &&
    round.phase === 'answering' &&
    round.eligible &&
    !round.submitted;
  const watching = Boolean(round.activeTeam && team !== round.activeTeam);
  const isVolume = round.kind === 'voice-volume';
  let result = '';
  if (round.phase === 'audio-ready')
    result =
      round.kind === 'intro-song'
        ? 'Ждём, пока ведущий включит вступление.'
        : round.kind === 'finish-chorus'
          ? 'Варианты ответа появятся после фрагмента.'
          : isVolume
            ? 'Подготовь микрофон, пока ведущий не включил песню.'
            : 'Ждём, пока ведущий включит минусовку.';
  if (round.phase === 'answering') {
    if (watching) result = 'Сейчас отвечает другая команда.';
    else if (!round.eligible)
      result = 'Ты сможешь ответить со следующего задания.';
    else if (round.submitted)
      result = round.songSection
        ? 'Ответ принят. Дождись конца фрагмента.'
        : 'Ответ принят. Ждём остальных игроков.';
  }
  if (isVolume && round.phase === 'revealed') {
    result = watching
      ? 'Фрагмент закончился.'
      : `В зоне ${((round.volumeHeldMs ?? 0) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с. ${team ? 'Баллы команды' : 'Баллы'}: ${round.points ?? 0}.`;
  } else if (round.phase === 'revealed') {
    const points = round.points ?? 1;
    const missingAnswer = watching ? '' : 'Ответ не отправлен.';
    if (round.kind === 'word-substitution') {
      const outcome = round.submitted
        ? `${round.wordFound ? 'Подмена найдена.' : 'Подмена пропущена.'} ${round.replacementCorrect ? 'Замена верна.' : 'Замена не засчитана.'} ${points ? `+${points} ${points === 1 ? 'балл' : 'балла'}.` : ''}`.trim()
        : missingAnswer;
      result = `${outcome} Правильное слово: ${answerLabel(round)}.`;
    } else {
      const outcome = round.submitted
        ? round.correct
          ? `Верно! +${points} ${points === 1 ? 'балл' : 'балла'}.`
          : 'Ответ не совпал.'
        : missingAnswer;
      result = `${outcome} Правильный ответ: ${answerLabel(round)}.`;
    }
  }

  return (
    <section className={styles.player} aria-labelledby="player-round-title">
      <div className={styles.heading}>
        <h2 id="player-round-title">{roundTitle(round)}</h2>
        <span aria-live="polite">
          {round.phase === 'finished' ? 'Раунд завершён' : roundProgress(round)}
        </span>
      </div>
      {round.activeTeam && round.phase !== 'finished' && (
        <p>Ход команды {round.activeTeam}</p>
      )}
      {round.songSection && <h3>{songSectionLabels[round.songSection]}</h3>}
      {!choosingWord && <RoundPrompt round={round} phone />}
      {isVolume &&
        !watching &&
        (round.phase === 'audio-ready' ||
          (round.phase === 'answering' && round.eligible)) && (
          <VoiceVolume
            key={`${round.id}:${round.question}`}
            roundId={round.id}
            question={round.question}
            deadline={
              round.phase === 'answering' ? round.localDeadline : undefined
            }
            durationMs={round.volumeDurationMs ?? 0}
            onSample={onVolumeSample}
          />
        )}
      {round.phase === 'answering' && (
        <>
          <div className={styles.statusBar}>
            <div className={styles.phoneTimer}>
              <Countdown id="player-timer" deadline={round.localDeadline} />
            </div>
            {!isVolume && <AnswerCount round={round} />}
          </div>
          {round.kind === 'intro-song' &&
            round.eligible &&
            !round.submitted && (
              <p>
                Открыто {introStages[round.introStep ?? 0].seconds} с. За верный
                ответ сейчас
                {' — '}
                {introStages[round.introStep ?? 0].points}{' '}
                {round.introStep === 2 ? 'балл' : 'балла'}.
              </p>
            )}
          {round.kind === 'emoji-song' &&
            round.eligible &&
            !round.submitted && (
              <p>
                Назови песню.{' '}
                {round.hasHint
                  ? 'До подсказки — 2 балла, после — 1.'
                  : 'За верный ответ — 2 балла.'}
              </p>
            )}
          {round.kind === 'sing-missing-word' &&
            round.eligible &&
            !round.submitted && (
              <p>
                Пой под минусовку. Пропой строку с недостающим словом или только
                это слово.
              </p>
            )}
          {!isVolume &&
            round.eligible &&
            !round.submitted &&
            (round.choices ? (
              <div
                className={styles.answerChoices}
                role="group"
                aria-label="Следующая строка"
              >
                {round.choices.map((choice) => (
                  <Button
                    key={choice}
                    disabled={busy}
                    onClick={() => onAnswer(choice)}
                  >
                    {choice}
                  </Button>
                ))}
              </div>
            ) : choosingWord ? (
              <SubstitutionAnswer
                key={`${round.id}:${round.question}`}
                line={round.line}
                busy={busy}
                onAnswer={onAnswer}
              />
            ) : (
              <VoiceAnswer
                key={`${round.id}:${round.question}`}
                busy={busy}
                singing={round.kind === 'sing-missing-word'}
                onAnswer={onAnswer}
              />
            ))}
        </>
      )}
      <p role="status">{result}</p>
      <p>
        {team ? 'Счёт твоей команды' : 'Твой счёт'}:{' '}
        <strong id="player-score">{score}</strong>
      </p>
    </section>
  );
}
