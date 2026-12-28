import { useEffect, useRef } from 'react';
import { introStages } from '../../../../shared/game/intro-stages';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesOrderedAnswer,
  usesPerformanceScore,
  usesStagedPerformance,
} from '../../../../shared/game/question-kind';
import { songSectionLabels } from '../../../../shared/game/song-section';
import { maxSongTitleLength } from '../../../../shared/game/song-clip';
import { gameImageUrl } from '../../../entities/game';
import type { Round } from '../../../entities/room';
import { VoiceAnswer } from '../../../features/voice-answer';
import { VoiceVolume, VoiceVolumeTarget } from '../../../features/voice-volume';
import { Button, Countdown, WordLine } from '../../../shared/ui';
import type { HallStage } from '../../../../shared/game/hall-answer';
import { FinalWagerBoard } from './FinalWagerBoard';
import { HallAnswerBoard } from './HallAnswerBoard';
import { TopicBlitz } from './TopicBlitz';
import { MusicBingoBoard } from './MusicBingoBoard';
import { AuctionStatus } from './AuctionStatus';
import { CreativeLineRound } from './CreativeLineRound';
import { RoundAudio } from './RoundAudio';
import { IntroAudio } from './IntroAudio';
import { OrderLinesAnswer } from './OrderLinesAnswer';
import { SongPairAnswer } from './SongPairAnswer';
import {
  ArtistMatchAnswer,
  ArtistMatchOptions,
  SongCredits,
} from './ArtistMatch';
import { WordSearchAnswer, WordSearchBoard } from './WordSearch';
import { SubstitutionAnswer } from './SubstitutionAnswer';
import styles from './VoiceRound.module.css';

function roundProgress(round: Round) {
  if ((round.roundCount ?? 0) > 1)
    return `Раунд ${round.roundNumber} из ${round.roundCount} · Задание ${round.roundQuestion} из ${round.roundQuestionCount}`;
  return `Задание ${round.question} из ${round.total}`;
}

function roundTitle(round: Round) {
  if (round.kind === 'intro-song') return 'Угадай по вступлению';
  if (round.kind === 'seconds-auction') return 'Аукцион секунд';
  if (round.kind === 'music-bingo') return 'Музыкальное бинго';
  if (round.kind === 'topic-blitz') return 'Блиц по теме';
  if (round.kind === 'hall-answer') return 'Угадай ответ зала';
  if (round.kind === 'final-wager') return 'Финальная ставка';
  if (round.kind === 'chorus-song') return 'С места припева';
  if (round.kind === 'voice-only') return 'Только голос';
  if (round.kind === 'song-pair') return 'Две песни подряд';
  if (round.kind === 'original-cover') return 'Оригинал и кавер';
  if (round.kind === 'song-moments') return 'Одна песня, три момента';
  if (round.kind === 'finish-chorus') return 'Допой припев';
  if (round.kind === 'guess-artist') return 'Кто поёт?';
  if (round.kind === 'guess-decade') return 'Из какого десятилетия?';
  if (round.kind === 'guess-film') return 'Из какого фильма?';
  if (round.kind === 'next-line') return 'Следующая строка';
  if (round.kind === 'reorder-lines') return 'Перепутанные строки';
  if (round.kind === 'song-timeline') return 'Музыкальная хронология';
  if (round.kind === 'odd-line') return 'Лишняя строка';
  if (round.kind === 'song-paraphrase') return 'Песня своими словами';
  if (round.kind === 'guess-song-line') return 'Угадай по строке';
  if (round.kind === 'three-clues') return 'Три подсказки';
  if (round.kind === 'pantomime') return 'Песенная пантомима';
  if (round.kind === 'hum-song') return 'Напой без слов';
  if (round.kind === 'karaoke-relay') return 'Караоке-эстафета';
  if (round.kind === 'sing-freeze') return 'Пой и замри';
  if (round.kind === 'sing-emotion') return 'Спой с эмоцией';
  if (round.kind === 'creative-line') return 'Придумай свою строчку';
  if (round.kind === 'picture-song') return 'Картина вместо названия';
  if (round.kind === 'word-search') return 'Песенный филворд';
  if (round.kind === 'artist-match') return 'Найди пару';
  if (round.kind === 'song-common') return 'Что их объединяет?';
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
  if (
    !('line' in round) ||
    round.creativeLine ||
    round.auction ||
    round.wager?.stage === 'bet' ||
    (round.bingo && round.phase !== 'audio-ready') ||
    usesStagedPerformance(round.kind)
  )
    return null;
  if ('songGroup' in round && round.songGroup)
    return <SongCredits songs={round.songGroup} label="Песни задания" />;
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

function answerLabel(round: Extract<Round, { phase: 'revealed' }>) {
  if (round.kind === 'song-pair') return round.answer.split('\n').join(' / ');
  if (round.kind === 'song-moments')
    return round.answer.split('\n').join(' → ');
  return [round.answer, ...round.alternatives].join(' / ');
}

function AnswerCount({
  round,
}: {
  round: Extract<Round, { phase: 'answering' }>;
}) {
  if (round.creativeLine)
    return (
      <p aria-live="polite">
        {round.creativeLine.ballot ? 'Проголосовали' : 'Написали'}{' '}
        {round.answeredCount} из {round.participantCount}
      </p>
    );
  if (round.kind === 'sing-emotion')
    return (
      <p aria-live="polite">
        Проголосовали {round.answeredCount} из {round.participantCount}
      </p>
    );
  if (round.wordSearch) {
    if (round.activeTeam)
      return <p aria-live="polite">Ищет команда {round.activeTeam}</p>;
    return (
      <p aria-live="polite">
        Нашли все песни {round.answeredCount} из {round.participantCount}
      </p>
    );
  }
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

function RelayStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { relay } = round;
  if (!relay || round.phase === 'finished') return null;
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue = `Сначала поёт ${relay.singers[0]}, затем — ${relay.singers[1]}.`;
  } else if (round.phase === 'answering') {
    cue = `Сейчас поёт ${relay.singers[relay.active]}.`;
    if (phone && relay.yourTurn === relay.active)
      cue = 'Твой ход. Пой под запись!';
    if (phone && relay.yourTurn === 1 && relay.active === 0)
      cue = 'Твой ход следующий. Приготовься!';
    if (!phone && relay.active === 0)
      cue += ` Следом поёт ${relay.singers[1]}.`;
  } else {
    cue =
      relay.awarded === undefined
        ? 'Фрагмент закончился. Ведущий оценивает эстафету.'
        : relay.awarded
          ? 'Эстафета засчитана. Каждый певший получил 1 балл.'
          : 'Эстафета завершилась без баллов.';
  }
  return (
    <div>
      <RecordingTitle title={relay.song} />
      {relay.artist && <p>{relay.artist}</p>}
      <p role="status">{cue}</p>
    </div>
  );
}

function FreezeStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { freeze } = round;
  if (!freeze || round.phase === 'finished') return null;
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue =
      phone && freeze.isSinger
        ? 'Твой ход. Начинай петь со звуком.'
        : `Поёт ${freeze.singer}.`;
  } else if (round.phase === 'answering') {
    if (freeze.stage === 'silent') cue = 'Продолжай про себя.';
    else if (freeze.stage === 'resume') cue = 'Звук вернулся. Подхвати песню!';
    else cue = 'Пой под запись.';
    if (phone && !freeze.isSinger) cue = `Сейчас выступает ${freeze.singer}.`;
  } else if (freeze.awarded === undefined) {
    cue = 'Ведущий оценивает, удалось ли попасть в нужное место.';
  } else {
    cue = freeze.awarded
      ? `${freeze.singer} получает 1 балл.`
      : 'Баллов за выступление нет.';
  }
  return (
    <div>
      <RecordingTitle title={freeze.song} />
      {freeze.artist && <p>{freeze.artist}</p>}
      <p role="status">{cue}</p>
      {round.phase === 'audio-ready' && (!phone || freeze.isSinger) && (
        <p>{round.line}</p>
      )}
    </div>
  );
}

function EmotionStatus({
  round,
  phone = false,
}: {
  round: Round;
  phone?: boolean;
}) {
  const { emotion } = round;
  if (!emotion || !('line' in round)) return null;
  let cue: string;
  if (round.phase === 'audio-ready') {
    cue =
      phone && emotion.isSinger
        ? 'Твой ход. Спой припев в заданной манере.'
        : `Поёт ${emotion.singer}. После выступления зрители голосуют.`;
  } else if (round.phase === 'answering') {
    if (!phone) cue = 'Зал голосует за выступление.';
    else if (emotion.isSinger) cue = 'Дождись результатов голосования.';
    else if (round.submitted) cue = 'Твой голос принят.';
    else if (!round.eligible)
      cue = 'Ты сможешь проголосовать в следующем задании.';
    else cue = 'Удалось передать заданную эмоцию?';
  } else {
    const { positive = 0, negative = 0 } = emotion.votes ?? {};
    cue =
      positive > negative
        ? `${emotion.singer} получает 1 балл.`
        : 'Баллов за выступление нет.';
  }
  return (
    <div>
      <RecordingTitle title={emotion.song} />
      {emotion.artist && <p>{emotion.artist}</p>}
      <p>
        <strong>{round.line}</strong>
      </p>
      <p role="status">{cue}</p>
      {emotion.votes && (
        <p>
          «Удалось» — {emotion.votes.positive}, «Не удалось» —{' '}
          {emotion.votes.negative}.
        </p>
      )}
    </div>
  );
}

function RoundTimer({
  round,
  id,
}: {
  round: Extract<Round, { phase: 'answering' }>;
  id: string;
}) {
  if (!round.relay) return <Countdown id={id} deadline={round.localDeadline} />;
  const handoff = round.relay.active === 0 ? round.relay.handoffAt : undefined;
  const deadline =
    handoff === undefined
      ? round.localDeadline
      : round.localDeadline - (round.deadline - handoff);
  return (
    <div>
      <span>{handoff === undefined ? 'До конца' : 'До передачи хода'} </span>
      <Countdown id={id} deadline={deadline} />
    </div>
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
  onScorePerformance: (awarded: boolean) => void;
  onBlitzReview: (id: number, accepted: boolean) => void;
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
  onScorePerformance,
  onBlitzReview,
  onPlayback,
  onSkipAudio,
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
  if (round.kind === 'chorus-song') clipLabel = 'Включить припев';
  if (round.kind === 'creative-line') clipLabel = 'Послушать фрагмент';
  if (round.bingo) clipLabel = 'Включить фрагмент';
  if (round.auction?.current)
    clipLabel = `Включить ${round.auction.current.seconds} с`;
  if (round.kind === 'voice-only') clipLabel = 'Включить голос';
  if (round.kind === 'song-pair')
    clipLabel =
      round.clipIndex === 1
        ? 'Включить второй фрагмент'
        : 'Включить первый фрагмент';
  if (round.kind === 'original-cover')
    clipLabel =
      round.clipIndex === 1 ? 'Включить вторую версию' : 'Включить оригинал';
  if (round.kind === 'song-moments')
    clipLabel = `Включить фрагмент ${(round.clipIndex ?? 0) + 1}`;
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
          {round.phase === 'finished' ? 'Игра завершена' : roundTitle(round)}
        </h1>
        {round.phase !== 'finished' && <span>{roundProgress(round)}</span>}
      </header>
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
          {round.songTitle && (
            <RecordingTitle title={round.songTitle} year={round.releaseYear} />
          )}
          {!isPerformance &&
            !round.creativeLine &&
            !round.wager &&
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

interface PlayerProps {
  round: Round;
  score: number;
  team?: number;
  busy: boolean;
  onAnswer: (answer: string, selectedWord?: number) => void;
  onLineVote: (index: number) => void;
  onBid: (seconds: number) => void;
  onBingoMark: (cell: number, draw: number) => void;
  onBlitzSubmit: (title: string) => Promise<boolean>;
  onHallChoice: (option: number, stage: HallStage) => void;
  onFinalStake: (stake: number) => void;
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
  onLineVote,
  onBid,
  onBingoMark,
  onBlitzSubmit,
  onHallChoice,
  onFinalStake,
  onVolumeSample,
}: PlayerProps) {
  if (round.phase === 'waiting') return <p>Ждём начала раунда.</p>;
  const choosingWord =
    round.kind === 'word-substitution' &&
    round.phase === 'answering' &&
    round.eligible &&
    !round.submitted;
  const watching = Boolean(round.activeTeam && team !== round.activeTeam);
  const isRelay = round.kind === 'karaoke-relay';
  const isFreeze = round.kind === 'sing-freeze';
  const isEmotion = round.kind === 'sing-emotion';
  const isPerformance = usesStagedPerformance(round.kind);
  const isVolume = round.kind === 'voice-volume';
  const isSongMoments = round.kind === 'song-moments';
  const isTimeline = round.kind === 'song-timeline';
  const orderItem = isTimeline ? 'song' : 'line';
  const isReordering = usesOrderedAnswer(round.kind);
  const isWordSearch = round.kind === 'word-search';
  const isArtistMatch = round.kind === 'artist-match';
  const isSongPair = round.kind === 'song-pair';
  const isOriginalCover = round.kind === 'original-cover';
  const isHumming = round.kind === 'hum-song';
  const isPerforming = round.phase === 'answering' && round.isPerformer;
  let choiceLabel = 'Следующая строка';
  if (isEmotion) choiceLabel = 'Голосование за исполнение';
  if (round.kind === 'guess-artist') choiceLabel = 'Исполнитель';
  if (round.kind === 'guess-decade') choiceLabel = 'Десятилетие';
  if (round.kind === 'guess-film') choiceLabel = 'Фильм, мультфильм или сериал';
  if (round.kind === 'song-common') choiceLabel = 'Общий признак';
  if (round.kind === 'odd-line') choiceLabel = 'Лишняя строка';
  let result = '';
  if (round.phase === 'audio-ready') {
    result = 'Ждём, пока ведущий включит минусовку.';
    if (isVolume) result = 'Подготовь микрофон, пока ведущий не включил песню.';
    if (answersAfterClip(round.kind))
      result = 'Варианты ответа появятся после фрагмента.';
    if (round.kind === 'intro-song')
      result = 'Ждём, пока ведущий включит вступление.';
    if (round.kind === 'chorus-song' || round.kind === 'voice-only')
      result = 'После фрагмента сможешь ввести название песни.';
    if (isSongPair) result = 'Поля ответа откроются после второго фрагмента.';
    if (isOriginalCover)
      result = 'После обеих версий сможешь ввести название песни.';
    if (isSongMoments)
      result = `Фрагмент ${(round.clipIndex ?? 0) + 1} из 3. Ответ откроется после всех трёх.`;
  }
  if (round.phase === 'answering') {
    if (isPerforming) result = '';
    else if (watching) result = 'Сейчас отвечает другая команда.';
    else if (!round.eligible)
      result = 'Ты сможешь ответить со следующего задания.';
    else if (round.submitted && isWordSearch) result = 'Все песни найдены.';
    else if (round.submitted)
      result = round.songSection
        ? 'Ответ принят. Дождись конца фрагмента.'
        : 'Ответ принят. Ждём остальных игроков.';
  }
  if (isVolume && round.phase === 'revealed') {
    result = watching
      ? 'Фрагмент закончился.'
      : `В зоне ${((round.volumeHeldMs ?? 0) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} с. ${team ? 'Баллы команды' : 'Баллы'}: ${round.points ?? 0}.`;
  } else if (round.phase === 'revealed' && round.wordSearch) {
    result = watching
      ? ''
      : `Найдено ${round.wordSearch.found.length} из ${round.wordSearch.total}.`;
  } else if (round.phase === 'revealed') {
    const points = round.points ?? 1;
    const missingAnswer =
      watching || round.isPerformer ? '' : 'Ответ не отправлен.';
    if (isArtistMatch) {
      result = round.submitted
        ? `Верных пар ${round.points ?? 0} из ${round.artistPairs?.length ?? 0}.`
        : missingAnswer;
    } else if (isSongPair) {
      const outcome = round.submitted
        ? `Угадано песен: ${points} из 2.`
        : missingAnswer;
      result = `${outcome} Песни: ${answerLabel(round)}.`.trim();
    } else if (round.kind === 'word-substitution') {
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
      const ending = usesAnswerChoices(round.kind) ? '' : '.';
      result =
        isReordering && !isSongMoments
          ? outcome
          : `${outcome} Правильный ответ: ${answerLabel(round)}${ending}`;
    }
  }

  if (round.auction)
    result = round.phase === 'revealed' ? `Песня — ${round.answer}.` : '';

  return (
    <section className={styles.player} aria-labelledby="player-round-title">
      <div className={styles.heading}>
        <h1 id="player-round-title">
          {round.phase === 'finished' ? 'Игра завершена' : roundTitle(round)}
        </h1>
        <p className={styles.score}>
          <strong id="player-score">{score}</strong>
          <span>{team ? 'Счёт команды' : 'Твой счёт'}</span>
        </p>
      </div>
      {round.phase !== 'finished' && (
        <>
          <p className={styles.progressLabel} aria-live="polite">
            {roundProgress(round)}
          </p>
          <progress
            className={styles.progress}
            value={round.question}
            max={round.total}
            aria-hidden="true"
          />
        </>
      )}
      {round.activeTeam && round.phase !== 'finished' && (
        <p>Ход команды {round.activeTeam}</p>
      )}
      {round.songSection && <h3>{songSectionLabels[round.songSection]}</h3>}
      {!choosingWord && !isPerforming && <RoundPrompt round={round} phone />}
      {isRelay && <RelayStatus round={round} phone />}
      {isFreeze && <FreezeStatus round={round} phone />}
      {isEmotion && <EmotionStatus round={round} phone />}
      {round.auction && round.phase !== 'finished' && (
        <AuctionStatus round={round} onBid={onBid} busy={busy} />
      )}
      {round.bingo && round.phase !== 'finished' && (
        <MusicBingoBoard round={round} onMark={onBingoMark} busy={busy} />
      )}
      {round.blitz && round.phase !== 'finished' && (
        <TopicBlitz round={round} busy={busy} onSubmit={onBlitzSubmit} />
      )}
      {round.hall && round.phase !== 'finished' && (
        <HallAnswerBoard round={round} onChoice={onHallChoice} busy={busy} />
      )}
      {round.wager && round.phase !== 'finished' && (
        <FinalWagerBoard round={round} busy={busy} onStake={onFinalStake} />
      )}
      {round.creativeLine && (
        <CreativeLineRound
          key={`${round.id}:${round.question}`}
          round={round}
          controls={{ busy, onWrite: onAnswer, onVote: onLineVote }}
        />
      )}
      {round.phase === 'answering' &&
        round.performerName &&
        (isPerforming ? (
          <div className={styles.songText}>
            <p>
              {isHumming ? 'Напой мелодию без слов.' : 'Покажи песню жестами.'}
            </p>
            <p>
              <strong>{round.songToAct}</strong>
            </p>
            {round.artistToAct && <p>{round.artistToAct}</p>}
          </div>
        ) : (
          <p>
            {isHumming ? 'Напевает' : 'Показывает'}{' '}
            <strong>{round.performerName}</strong>
          </p>
        ))}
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
          {!isFreeze && (
            <div className={styles.statusBar}>
              <div className={styles.phoneTimer}>
                <RoundTimer round={round} id="player-timer" />
              </div>
              {!isVolume &&
                !isPerformance &&
                !round.auction &&
                !round.bingo &&
                !round.blitz &&
                !round.hall &&
                !round.wager && <AnswerCount round={round} />}
            </div>
          )}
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
          {supportsTimedHint(round.kind) &&
            round.kind !== 'three-clues' &&
            round.eligible &&
            !round.submitted && (
              <p>
                Назови песню.{' '}
                {round.hasHint
                  ? 'До подсказки — 2 балла, после — 1.'
                  : 'За верный ответ — 2 балла.'}
              </p>
            )}
          {round.kind === 'three-clues' &&
            round.eligible &&
            !round.submitted && (
              <p>
                Назови песню. За верный ответ по первой подсказке — 3 балла, по
                второй — 2, по третьей — 1.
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
          {isReordering &&
            round.eligible &&
            !round.submitted &&
            round.choices && (
              <OrderLinesAnswer
                key={`${round.id}:${round.question}`}
                lines={round.choices}
                busy={busy}
                item={isSongMoments ? 'clip' : orderItem}
                onAnswer={onAnswer}
              />
            )}
          {round.wordSearch &&
            (round.eligible && !round.submitted ? (
              <WordSearchAnswer
                key={`${round.id}:${round.question}`}
                search={round.wordSearch}
                busy={busy}
                onAnswer={onAnswer}
              />
            ) : (
              <WordSearchBoard search={round.wordSearch} />
            ))}
          {isSongPair && round.eligible && !round.submitted && (
            <SongPairAnswer
              key={`${round.id}:${round.question}`}
              busy={busy}
              onAnswer={onAnswer}
            />
          )}
          {round.artistMatch && round.eligible && !round.submitted && (
            <ArtistMatchAnswer
              key={`${round.id}:${round.question}`}
              board={round.artistMatch}
              busy={busy}
              onAnswer={onAnswer}
            />
          )}
          {!isVolume &&
            !round.creativeLine &&
            !round.blitz &&
            !round.hall &&
            !isReordering &&
            !isWordSearch &&
            !isArtistMatch &&
            !isSongPair &&
            round.eligible &&
            !round.submitted &&
            (round.choices ? (
              <div
                className={styles.answerChoices}
                role="group"
                aria-label={choiceLabel}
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
                maxLength={
                  isOriginalCover || isHumming || round.auction || round.wager
                    ? maxSongTitleLength
                    : undefined
                }
                showKeyboardInput={
                  round.kind === 'guess-song-line' ||
                  round.kind === 'three-clues' ||
                  round.kind === 'pantomime' ||
                  isHumming ||
                  round.kind === 'picture-song' ||
                  round.kind === 'chorus-song' ||
                  round.kind === 'voice-only' ||
                  isOriginalCover ||
                  Boolean(round.auction) ||
                  Boolean(round.wager)
                }
                onAnswer={onAnswer}
              />
            ))}
        </>
      )}
      <p className={styles.feedback} role="status">
        {!isPerformance &&
          !round.creativeLine &&
          !round.bingo &&
          !round.blitz &&
          !round.hall &&
          !round.wager &&
          result}
      </p>
      {round.phase === 'revealed' && round.artistPairs && (
        <SongCredits songs={round.artistPairs} label="Правильные пары" />
      )}
      {round.phase === 'revealed' && round.explanation && (
        <p>{round.explanation}</p>
      )}
      {round.phase === 'revealed' && round.songTitle && (
        <RecordingTitle title={round.songTitle} year={round.releaseYear} />
      )}
      {!isPerformance &&
        !round.creativeLine &&
        !round.wager &&
        round.phase === 'revealed' &&
        round.songArtist && <p>{round.songArtist}</p>}
      {round.phase === 'revealed' && round.recordingArtists && (
        <p>
          Оригинал — {round.recordingArtists[0]}. Вторая версия —{' '}
          {round.recordingArtists[1]}.
        </p>
      )}
    </section>
  );
}

function RecordingTitle({ title, year }: { title: string; year?: number }) {
  return (
    <p>
      Песня «{title}»{year === undefined ? '' : `, ${year}`}
    </p>
  );
}
