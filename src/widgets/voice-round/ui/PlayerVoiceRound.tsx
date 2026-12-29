import { introStages } from '../../../../shared/game/intro-stages';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesOrderedAnswer,
  usesStagedPerformance,
} from '../../../../shared/game/question-kind';
import { songSectionLabels } from '../../../../shared/game/song-section';
import { maxSongTitleLength } from '../../../../shared/game/song-clip';
import type { Round } from '../../../entities/room';
import { VoiceAnswer } from '../../../features/voice-answer';
import { VoiceVolume } from '../../../features/voice-volume';
import { Button } from '../../../shared/ui';
import type { HallStage } from '../../../../shared/game/hall-answer';
import { FinalWagerBoard } from './FinalWagerBoard';
import { HallAnswerBoard } from './HallAnswerBoard';
import { TopicBlitz } from './TopicBlitz';
import { MusicBingoBoard } from './MusicBingoBoard';
import { AuctionStatus } from './AuctionStatus';
import { CreativeLineRound } from './CreativeLineRound';
import { OrderLinesAnswer } from './OrderLinesAnswer';
import { SongPairAnswer } from './SongPairAnswer';
import { ArtistMatchAnswer } from './ArtistMatchAnswer';
import { SongCredits } from './SongCredits';
import { WordSearchAnswer } from './WordSearchAnswer';
import { WordSearchBoard } from './WordSearchBoard';
import { SubstitutionAnswer } from './SubstitutionAnswer';
import styles from './VoiceRound.module.css';
import { roundProgress, roundTitle, answerLabel } from './roundLabels';
import { RoundPrompt } from './RoundPrompt';
import { AnswerCount } from './AnswerCount';
import { RelayStatus } from './RelayStatus';
import { FreezeStatus } from './FreezeStatus';
import { EmotionStatus } from './EmotionStatus';
import { RoundTimer } from './RoundTimer';
import { RecordingTitle } from './RecordingTitle';
import { KaraokeGapsDisplay } from './KaraokeGaps';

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
  if (round.phase === 'waiting') {
    return <p>Ждём начала раунда.</p>;
  }
  if (round.phase === 'round-ended') {
    return <p role="status">Раунд завершён. Ждём начала следующего.</p>;
  }
  if (round.karaokeGaps) {
    return (
      <section className={styles.player}>
        <h1>
          {round.phase === 'finished' ? 'Игра завершена' : roundTitle(round)}
        </h1>
        <KaraokeGapsDisplay
          key={`${round.id}:${round.question}`}
          round={{ ...round, karaokeGaps: round.karaokeGaps }}
        />
        {round.phase === 'audio-ready' && (
          <p>Ждём, пока ведущий включит минусовку.</p>
        )}
      </section>
    );
  }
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
  if (isEmotion) {
    choiceLabel = 'Голосование за исполнение';
  }
  if (round.kind === 'guess-artist') {
    choiceLabel = 'Исполнитель';
  }
  if (round.kind === 'guess-decade') {
    choiceLabel = 'Десятилетие';
  }
  if (round.kind === 'guess-film') {
    choiceLabel = 'Фильм, мультфильм или сериал';
  }
  if (round.kind === 'song-common') {
    choiceLabel = 'Общий признак';
  }
  if (round.kind === 'odd-line') {
    choiceLabel = 'Лишняя строка';
  }
  let result = '';
  if (round.phase === 'audio-ready') {
    result = 'Ждём, пока ведущий включит минусовку.';
    if (isVolume) {
      result = 'Подготовь микрофон, пока ведущий не включил песню.';
    }
    if (answersAfterClip(round.kind)) {
      result = 'Варианты ответа появятся после фрагмента.';
    }
    if (round.kind === 'intro-song') {
      result = 'Ждём, пока ведущий включит вступление.';
    }
    if (round.kind === 'chorus-song' || round.kind === 'voice-only') {
      result = 'После фрагмента сможешь ввести название песни.';
    }
    if (isSongPair) {
      result = 'Поля ответа откроются после второго фрагмента.';
    }
    if (isOriginalCover) {
      result = 'После обеих версий сможешь ввести название песни.';
    }
    if (isSongMoments) {
      result = `Фрагмент ${(round.clipIndex ?? 0) + 1} из 3. Ответ откроется после всех трёх.`;
    }
  }
  if (round.phase === 'answering') {
    if (isPerforming) {
      result = '';
    } else if (watching) {
      result = 'Сейчас отвечает другая команда.';
    } else if (!round.eligible) {
      result = 'Ты сможешь ответить со следующего задания.';
    } else if (round.submitted && isWordSearch) {
      result = 'Все песни найдены.';
    } else if (round.submitted) {
      result = round.songSection
        ? 'Ответ принят. Дождись конца фрагмента.'
        : 'Ответ принят. Ждём остальных игроков.';
    }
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
    // Решение ведущего важнее сверки строк.
    const judgedOutcome =
      round.judged === undefined
        ? undefined
        : round.judged
          ? `Ведущий засчитал. +${points} ${points === 1 ? 'балл' : 'балла'}.`
          : 'Ведущий отклонил. Без баллов.';
    const missingAnswer =
      watching || round.isPerformer ? '' : 'Ответ не отправлен.';
    if (isArtistMatch) {
      result = round.submitted
        ? `Верных пар ${round.points ?? 0} из ${round.artistPairs?.length ?? 0}.`
        : missingAnswer;
    } else if (isSongPair) {
      const outcome = round.submitted
        ? (judgedOutcome ?? `Угадано песен: ${points} из 2.`)
        : missingAnswer;
      result = `${outcome} Песни: ${answerLabel(round)}.`.trim();
    } else if (round.kind === 'word-substitution') {
      const outcome = round.submitted
        ? (judgedOutcome ??
          `${round.wordFound ? 'Подмена найдена.' : 'Подмена пропущена.'} ${round.replacementCorrect ? 'Замена верна.' : 'Замена не засчитана.'} ${points ? `+${points} ${points === 1 ? 'балл' : 'балла'}.` : ''}`.trim())
        : missingAnswer;
      result = `${outcome} Правильное слово: ${answerLabel(round)}.`;
    } else {
      const outcome = round.submitted
        ? (judgedOutcome ??
          (round.correct
            ? `Верно! +${points} ${points === 1 ? 'балл' : 'балла'}.`
            : 'Ответ не совпал.'))
        : missingAnswer;
      const ending = usesAnswerChoices(round.kind) ? '' : '.';
      result =
        isReordering && !isSongMoments
          ? outcome
          : `${outcome} Правильный ответ: ${answerLabel(round)}${ending}`;
    }
  }

  if (round.auction) {
    result = round.phase === 'revealed' ? `Песня — ${round.answer}.` : '';
  }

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
