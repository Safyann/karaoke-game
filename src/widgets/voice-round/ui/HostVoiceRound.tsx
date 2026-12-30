import { useEffect, useRef } from 'react';
import {
  answersAfterClip,
  usesPerformanceScore,
  usesStagedPerformance,
} from '../../../../shared/game/question-kind';
import { songSectionLabels } from '../../../../shared/game/song-section';
import type { Round } from '../../../entities/room';
import { VoiceVolumeTarget } from '../../../features/voice-volume';
import { Button } from '../../../shared/ui';
import { FinalWagerBoard } from './FinalWagerBoard';
import { HallAnswerBoard } from './HallAnswerBoard';
import { TopicBlitz } from './TopicBlitz';
import { MusicBingoBoard } from './MusicBingoBoard';
import { AuctionStatus } from './AuctionStatus';
import { CreativeLineRound } from './CreativeLineRound';
import { RoundAudio } from './RoundAudio';
import { IntroAudio } from './IntroAudio';
import { ArtistMatchOptions } from './ArtistMatchOptions';
import { SongCredits } from './SongCredits';
import { WordSearchBoard } from './WordSearchBoard';
import styles from './VoiceRound.module.css';
import { roundProgress, roundTitle, answerLabel } from './roundLabels';
import { RoundPrompt } from './RoundPrompt';
import { AnswerCount } from './AnswerCount';
import { RelayStatus } from './RelayStatus';
import { FreezeStatus } from './FreezeStatus';
import { EmotionStatus } from './EmotionStatus';
import { RoundTimer } from './RoundTimer';
import { RoundRecordingTitle } from './RecordingTitle';
import { KaraokeHost } from './KaraokeGaps';

interface HostProps {
  round: Round;
  audioUrl?: string;
  audioStartSeconds?: number;
  audioEndSeconds?: number;
  themeTitle?: string;
  busy: boolean;
  onAdvance: () => void;
  onScorePerformance: (awarded: boolean) => void;
  onBlitzReview: (id: number, accepted: boolean) => void;
  onJudge: (number: number, counted: boolean) => void;
  onPlayback: (step?: number) => void;
  onSkipAudio: () => void;
  onKaraokeTranscript: (text: string, attempt: number) => Promise<void>;
  onRestartKaraoke: (attempt: number) => void;
}

export function HostVoiceRound({
  round,
  audioUrl,
  audioStartSeconds,
  audioEndSeconds,
  themeTitle,
  busy,
  onAdvance,
  onScorePerformance,
  onBlitzReview,
  onJudge,
  onPlayback,
  onSkipAudio,
  onKaraokeTranscript,
  onRestartKaraoke,
}: HostProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isVolume = round.kind === 'voice-volume';
  const isRelay = round.kind === 'karaoke-relay';
  const isFreeze = round.kind === 'sing-freeze';
  const isEmotion = round.kind === 'sing-emotion';
  const isPerformance = usesStagedPerformance(round.kind);
  const awaitingPerformanceScore =
    usesPerformanceScore(round.kind) &&
    round.phase === 'revealed' &&
    (round.freeze ?? round.relay)?.awarded === undefined;
  let clipLabel = 'Включить фрагмент';
  if (round.kind === 'chorus-song') {
    clipLabel = 'Включить припев';
  }
  if (round.kind === 'creative-line') {
    clipLabel = 'Послушать фрагмент';
  }
  if (round.bingo) {
    clipLabel = 'Включить фрагмент';
  }
  if (round.auction?.current) {
    clipLabel = `Включить ${round.auction.current.seconds} с`;
  }
  if (round.kind === 'voice-only') {
    clipLabel = 'Включить голос';
  }
  if (round.kind === 'song-pair') {
    clipLabel =
      round.clipIndex === 1
        ? 'Включить второй фрагмент'
        : 'Включить первый фрагмент';
  }
  if (round.kind === 'original-cover') {
    clipLabel =
      round.clipIndex === 1 ? 'Включить вторую версию' : 'Включить оригинал';
  }
  if (round.kind === 'song-moments') {
    clipLabel = `Включить фрагмент ${(round.clipIndex ?? 0) + 1}`;
  }
  useEffect(() => {
    if (
      round.phase === 'audio-ready' ||
      round.phase === 'answering' ||
      round.phase === 'round-ended' ||
      round.phase === 'finished'
    ) {
      heading.current?.focus();
    }
  }, [round.phase, round.question]);

  if (round.phase === 'round-ended') {
    return (
      <section className={styles.stage} aria-labelledby="round-title">
        <h1 id="round-title" ref={heading} tabIndex={-1}>
          Раунд завершён
        </h1>
        <Button onClick={onAdvance} disabled={busy}>
          Следующий раунд
        </Button>
      </section>
    );
  }

  if (round.karaokeGaps && round.phase !== 'finished') {
    return (
      <section className={styles.stage} aria-labelledby="round-title">
        <h1 id="round-title" ref={heading} tabIndex={-1}>
          {roundTitle(round)}
        </h1>
        <RoundRecordingTitle round={round} />
        <KaraokeHost
          key={`${round.id}:${round.question}`}
          round={{ ...round, karaokeGaps: round.karaokeGaps }}
          audioUrl={audioUrl}
          busy={busy}
          onPlayback={onPlayback}
          onSkipAudio={onSkipAudio}
          onTranscript={onKaraokeTranscript}
          onRestart={onRestartKaraoke}
        />
        {round.phase === 'revealed' && (
          <Button disabled={busy} onClick={onAdvance}>
            {round.question === round.total
              ? 'Показать итоги'
              : round.roundEnd
                ? 'Следующий раунд'
                : 'Следующая песня'}
          </Button>
        )}
      </section>
    );
  }

  return (
    <section className={styles.stage} aria-labelledby="round-title">
      <header className={styles.heading}>
        <h1 id="round-title" ref={heading} tabIndex={-1}>
          {round.phase === 'finished' ? 'Игра завершена' : roundTitle(round)}
        </h1>
        {round.phase !== 'finished' && <span>{roundProgress(round)}</span>}
      </header>
      {round.phase === 'finished' && round.karaokeGaps && (
        <p>
          Попадания:{' '}
          <strong>
            {round.karaokeGaps.hits} из {round.karaokeGaps.total}
          </strong>
        </p>
      )}
      {round.phase !== 'finished' && (
        <progress
          className={styles.progress}
          value={round.question}
          max={round.total}
          aria-hidden="true"
        />
      )}
      {themeTitle &&
        round.phase !== 'finished' &&
        (round.roundCount ?? 0) > 1 && <p>{themeTitle}</p>}
      {round.activeTeam && round.phase !== 'finished' && (
        <p>Ход команды {round.activeTeam}</p>
      )}
      {round.songSection && <h2>{songSectionLabels[round.songSection]}</h2>}
      <RoundRecordingTitle round={round} />
      {isVolume && round.phase === 'audio-ready' && (
        <p>Пусть игроки настроят микрофоны. Затем включите песню.</p>
      )}
      <RoundPrompt round={round} />
      {round.wager && round.phase !== 'finished' && (
        <FinalWagerBoard round={round} busy={busy} />
      )}
      {round.hall && round.phase !== 'finished' && (
        <HallAnswerBoard round={round} />
      )}
      {round.blitz && round.phase !== 'finished' && (
        <TopicBlitz round={round} busy={busy} onReview={onBlitzReview} />
      )}
      {round.creativeLine && <CreativeLineRound round={round} />}
      {round.bingo && round.phase !== 'finished' && (
        <MusicBingoBoard round={round} />
      )}
      {round.auction && round.phase !== 'finished' && (
        <AuctionStatus round={round} />
      )}
      {isRelay && <RelayStatus round={round} />}
      {isFreeze && <FreezeStatus round={round} />}
      {isEmotion && <EmotionStatus round={round} />}
      {isEmotion && round.phase === 'audio-ready' && (
        <>
          {audioUrl && (
            <RoundAudio
              key={`${round.id}:${round.question}:cue`}
              src={audioUrl}
              startSeconds={audioStartSeconds}
              endSeconds={audioEndSeconds}
              ready={false}
              busy={busy}
              playLabel="Послушать фрагмент"
            />
          )}
          <div className={styles.statusBar}>
            <Button disabled={busy} onClick={() => onPlayback()}>
              Открыть голосование
            </Button>
            <button
              type="button"
              className={styles.skip}
              disabled={busy}
              onClick={onSkipAudio}
            >
              Пропустить задание
            </button>
          </div>
        </>
      )}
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
      {(answersAfterClip(round.kind) || round.auction) &&
        round.phase === 'audio-ready' && (
          <RoundAudio
            key={`${round.id}:${round.question}:clip:${round.auction?.current?.attempt ?? round.clipIndex ?? 0}`}
            src={audioUrl}
            startSeconds={audioStartSeconds}
            endSeconds={audioEndSeconds}
            ready
            busy={busy}
            playLabel={clipLabel}
            onClipEnd={() =>
              onPlayback(
                round.bingo?.draw ??
                  round.auction?.current?.attempt ??
                  round.clipIndex,
              )
            }
            onSkip={onSkipAudio}
          />
        )}
      {(round.kind === 'backing-track' ||
        round.kind === 'sing-missing-word' ||
        isVolume ||
        usesPerformanceScore(round.kind)) &&
        (round.phase === 'audio-ready' || round.phase === 'answering') && (
          <RoundAudio
            key={`${round.id}:${round.question}`}
            src={audioUrl}
            startSeconds={audioStartSeconds}
            endSeconds={audioEndSeconds}
            ready={round.phase === 'audio-ready'}
            busy={busy}
            allowReplay={!isPerformance}
            silenceInMiddle={isFreeze}
            playLabel={
              (isVolume || isPerformance) && round.phase === 'audio-ready'
                ? 'Включить песню'
                : undefined
            }
            onPlayback={onPlayback}
            onSkip={onSkipAudio}
          />
        )}
      {round.phase === 'answering' && (
        <>
          {round.performerName && (
            <p>
              {round.kind === 'hum-song' ? 'Напевает' : 'Показывает'}{' '}
              <strong>{round.performerName}</strong>
            </p>
          )}
          {round.wordSearch && <WordSearchBoard search={round.wordSearch} />}
          {round.artistMatch && (
            <ArtistMatchOptions board={round.artistMatch} />
          )}
          {round.choices && !isEmotion && round.kind !== 'song-moments' && (
            <ol>
              {round.choices.map((choice) => (
                <li key={choice}>{choice}</li>
              ))}
            </ol>
          )}
          {!isFreeze && (
            <div className={styles.statusBar}>
              <RoundTimer round={round} id="host-timer" />
              {isVolume ? (
                <VoiceVolumeTarget
                  deadline={round.localDeadline}
                  durationMs={round.volumeDurationMs ?? 0}
                />
              ) : (
                (!isPerformance || isEmotion) &&
                !round.auction &&
                !round.bingo &&
                !round.blitz &&
                !round.hall &&
                !round.wager && <AnswerCount round={round} />
              )}
            </div>
          )}
        </>
      )}
      {round.phase === 'revealed' && (
        <>
          {!isVolume &&
            !round.creativeLine &&
            !round.bingo &&
            !round.blitz &&
            !round.hall &&
            !round.wager &&
            !isPerformance &&
            round.kind !== 'reorder-lines' &&
            round.kind !== 'song-timeline' &&
            round.kind !== 'word-search' &&
            round.kind !== 'artist-match' && (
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
          {round.recordingArtists && (
            <p>
              Оригинал — {round.recordingArtists[0]}. Вторая версия —{' '}
              {round.recordingArtists[1]}.
            </p>
          )}
          {!isPerformance &&
            !round.creativeLine &&
            !round.wager &&
            !round.songTitle &&
            round.songArtist && <p>{round.songArtist}</p>}
          {round.artistPairs && (
            <SongCredits songs={round.artistPairs} label="Правильные пары" />
          )}
          {round.explanation && <p>{round.explanation}</p>}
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
          {awaitingPerformanceScore && (
            <div className={styles.statusBar}>
              <Button disabled={busy} onClick={() => onScorePerformance(true)}>
                {isRelay ? 'Засчитать эстафету' : 'Попал в песню'}
              </Button>
              <Button disabled={busy} onClick={() => onScorePerformance(false)}>
                Без баллов
              </Button>
            </div>
          )}
          {round.answers?.map(
            ({ number, name, text, points, maxPoints, judged }) => (
              <div key={number} className={styles.judgeBar}>
                <span>
                  <strong>{name}:</strong> {text}. Баллы: {points} из{' '}
                  {maxPoints}.
                </span>
                <Button
                  disabled={busy || judged === true}
                  aria-label={`Засчитать ответ игрока «${name}»`}
                  onClick={() => onJudge(number, true)}
                >
                  Засчитать
                </Button>
                <Button
                  disabled={busy || judged === false}
                  aria-label={`Отклонить ответ игрока «${name}»`}
                  onClick={() => onJudge(number, false)}
                >
                  Отклонить
                </Button>
              </div>
            ),
          )}
          <Button
            disabled={
              busy || awaitingPerformanceScore || Boolean(round.blitz?.pending)
            }
            onClick={onAdvance}
          >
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
