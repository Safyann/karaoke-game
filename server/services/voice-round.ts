import { randomInt, randomUUID } from 'node:crypto';
import type { GameTheme, QuestionKind } from '../models/game-themes.ts';
import {
  isAudioQuestion,
  roundStarts,
  showsSongCreditsDuringPlay,
} from '../models/game-themes.ts';
import type { GameQuestion } from '../models/game-themes.ts';
import { wordQuestionPrompt } from '../models/question-phrase.ts';
import { createKaraokeGaps } from './karaoke-gaps.ts';
import {
  isKaraokeQuestion,
  karaokeRecognitionGraceMs,
} from '../../shared/game/karaoke-gaps.ts';
import type { KaraokeGapsView } from '../../shared/game/karaoke-gaps.ts';
import {
  creativeLineVoteSeconds,
  maxCreativeLineLength,
  type CreativeLineView,
} from '../../shared/game/creative-line.ts';
import {
  auctionBiddingSeconds,
  type SecondsAuctionView,
} from '../../shared/game/seconds-auction.ts';
import type {
  HallAnswerView,
  HallStage,
} from '../../shared/game/hall-answer.ts';
import type { FinalWagerView } from '../../shared/game/final-wager.ts';
import { createFinalWager } from './final-wager.ts';
import { createHallAnswer } from './hall-answer.ts';
import type { TopicBlitzView } from '../../shared/game/topic-blitz.ts';
import { createTopicBlitz } from './topic-blitz.ts';
import type { MusicBingoView } from '../../shared/game/music-bingo.ts';
import { createMusicBingo } from './music-bingo.ts';
import { createSecondsAuction } from './seconds-auction.ts';
import { introStages } from '../../shared/game/intro-stages.ts';
import {
  answersAfterClip,
  supportsTimedHint,
  usesAnswerChoices,
  usesOrderedAnswer,
  usesClipSequence,
  usesLivePerformer,
  usesPerformanceScore,
  usesStagedPerformance,
} from '../../shared/game/question-kind.ts';
import { wordAt } from '../../shared/game/word-parts.ts';
import type { SongSection } from '../../shared/game/song-section.ts';
import { planTeamTurns } from './team-turns.ts';
import { createVolumeTracker } from './volume-tracker.ts';
import { volumePoints } from '../../shared/game/voice-volume.ts';
import {
  maxSongTitleLength,
  songClipLabel,
  singFreezeStage,
  type SingFreezeStage,
} from '../../shared/game/song-clip.ts';
import { wordSearchTitle } from '../../shared/game/word-search.ts';
import type {
  WordSearchMatch,
  WordSearchProgress,
} from '../../shared/game/word-search.ts';
import { createWordSearch, findWordSearchMatch } from './word-search.ts';
import type {
  ArtistMatchBoard,
  ArtistPair,
} from '../../shared/game/artist-match.ts';
import type { TimelineEntry } from '../../shared/game/song-timeline.ts';

export interface Player {
  number: number;
  name: string;
  score: number;
  team?: number;
}

type RoundPhase =
  | 'waiting'
  | 'audio-ready'
  | 'answering'
  | 'revealed'
  | 'round-ended'
  | 'finished';

type AdvancePhase = 'waiting' | 'revealed' | 'round-ended';

const emotionVotes = ['Удалось', 'Не удалось'] as const;

interface Submission {
  text: string;
  award: number;
  selectedWord?: number;
  points?: number;
  wordFound?: boolean;
  replacementCorrect?: boolean;
  judged?: boolean;
}

export interface JudgedAnswer {
  number: number;
  name: string;
  text: string;
  points: number;
  maxPoints: number;
  judged?: boolean;
}

interface RoundPosition {
  id: string;
  total: number;
  question: number;
  kind: QuestionKind;
  introStep?: number;
  clipIndex?: number;
  roundNumber: number;
  roundCount: number;
  roundQuestion: number;
  roundQuestionCount: number;
  roundEnd: boolean;
  songSection?: SongSection;
  songTitle?: string;
  songArtist?: string;
  activeTeam?: number;
  volumeDurationMs?: number;
  creativeLine?: CreativeLineView;
  auction?: SecondsAuctionView;
  bingo?: MusicBingoView;
  blitz?: TopicBlitzView;
  hall?: HallAnswerView;
  wager?: FinalWagerView;
  hallNeedsAudience?: true;
  karaokeGaps?: KaraokeGapsView;
  emotion?: {
    singer: string;
    isSinger: boolean;
    song: string;
    artist?: string;
    votes?: { positive: number; negative: number };
  };
  freeze?: {
    singer: string;
    isSinger: boolean;
    stage: SingFreezeStage;
    awarded?: boolean;
    song: string;
    artist?: string;
  };
  relay?: {
    singers: [string, string];
    active: 0 | 1;
    handoffAt?: number;
    yourTurn?: 0 | 1;
    awarded?: boolean;
    song: string;
    artist?: string;
  };
}

interface QuestionProgress extends RoundPosition {
  line: string;
  deadline: number;
  serverTime: number;
  eligible: boolean;
  submitted: boolean;
  answeredCount: number;
  participantCount: number;
  hint?: string;
  finalHint?: string;
  imageId?: string;
  wordSearch?: WordSearchProgress;
  performerName?: string;
  isPerformer?: true;
  hasHint: boolean;
  choices?: readonly string[];
  songGroup?: readonly ArtistPair[];
  artistMatch?: ArtistMatchBoard;
  volumeHeldMs?: number;
}

type RoundView =
  | (RoundPosition & { phase: 'waiting' | 'round-ended' | 'finished' })
  | (RoundPosition & { phase: 'audio-ready'; line: string })
  | (QuestionProgress & {
      phase: 'answering';
      songToAct?: string;
      artistToAct?: string;
    })
  | (QuestionProgress & {
      phase: 'revealed';
      answer: string;
      alternatives: readonly string[];
      correct?: boolean;
      points?: number;
      /** Ответы для ручной оценки: только в снимке ведущего. */
      answers?: readonly JudgedAnswer[];
      /** Решение уже принято: true — засчитано, false — отклонено. */
      judged?: boolean;
      wrongWordIndex?: number;
      wordFound?: boolean;
      replacementCorrect?: boolean;
      recordingArtists?: readonly [string, string];
      releaseYear?: number;
      explanation?: string;
      timeline?: readonly TimelineEntry[];
      artistPairs?: readonly ArtistPair[];
    });

function normalize(answer: string) {
  return wordSearchTitle(answer) || answer.trim();
}

// В фонотеке названия бывают с пометкой: «Песенка о медведях (Remastered)».
function titleKeys(title: string) {
  const short = title.replace(/\s*[([][^)\]]*[)\]]/gu, '');
  return [title, short].filter((text) => text.trim()).map(normalize);
}

function isAccepted({ answer, alternatives = [] }: GameQuestion, text: string) {
  return [answer, ...alternatives].flatMap(titleKeys).includes(normalize(text));
}

function shuffle<T>(items: T[]) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [items[index], items[other]] = [items[other], items[index]];
  }
}

export function createVoiceRound(
  players: Map<string, Player>,
  questions: GameTheme['questions'],
  now: () => number = Date.now,
  durationSeconds = 30,
  teamCount = 0,
) {
  const id = randomUUID();
  const starts = roundStarts(questions, teamCount > 0);
  const prompts = questions.map(wordQuestionPrompt);
  const { turns } = planTeamTurns(questions, teamCount);
  let phase: RoundPhase = 'waiting';
  let questionIndex = -1;
  let deadline = 0;
  let startedAt = 0;
  let introStep = 0;
  let clipIndex = 0;
  let auction: ReturnType<typeof createSecondsAuction> | undefined;
  let bingo: ReturnType<typeof createMusicBingo> | undefined;
  let blitz: ReturnType<typeof createTopicBlitz> | undefined;
  let hall: ReturnType<typeof createHallAnswer> | undefined;
  let wager: ReturnType<typeof createFinalWager> | undefined;
  let karaokeGaps: ReturnType<typeof createKaraokeGaps>;
  let participants = new Set<string>();
  let answers = new Map<string, Submission>();
  let lineBallot: { authorId: string; text: string }[] | undefined;
  const lineVotes = new Map<string, number>();
  let choices: string[] = [];
  let matchArtists: string[] = [];
  let volume = createVolumeTracker();
  let volumeTeamPoints = 0;
  let performerId: string | undefined;
  let lastPerformerNumber = 0;
  let performanceSingers: string[] | undefined;
  let performanceAwarded: boolean | undefined;
  const performanceStarts = new Map<number | undefined, number>();
  let wordSearch: ReturnType<typeof createWordSearch> | undefined;
  const foundWords = new Map<number | string, WordSearchMatch[]>();

  function currentRoundNumber() {
    return starts.filter((start) => start <= Math.max(0, questionIndex)).length;
  }

  function nextQuestionIndex() {
    if (phase === 'round-ended') {
      return starts[currentRoundNumber()] ?? questions.length;
    }
    return questionIndex + 1;
  }

  function emotionVoteTotals() {
    const positive = [...answers.values()].filter(
      ({ text }) => text === emotionVotes[0],
    ).length;
    return { positive, negative: answers.size - positive };
  }

  function lineVoteTotals() {
    const counts = (lineBallot ?? []).map(() => 0);
    for (const index of lineVotes.values()) {
      counts[index] += 1;
    }
    return { counts, best: Math.max(0, ...counts) };
  }

  function openLineVoting(time = now()) {
    lineBallot = [...answers].map(([authorId, { text }]) => ({
      authorId,
      text,
    }));
    if (lineBallot.length < 2) {
      reveal();
      return;
    }
    shuffle(lineBallot);
    deadline = time + creativeLineVoteSeconds * 1000;
  }

  function reveal() {
    phase = 'revealed';
    if (karaokeGaps) {
      return;
    }
    const {
      answer,
      alternatives = [],
      kind,
      line,
      artistPairs,
    } = questions[questionIndex];
    const prompt = prompts[questionIndex];
    if (kind === 'creative-line') {
      const { counts, best } = lineVoteTotals();
      if (best > 0) {
        lineBallot?.forEach(({ authorId }, index) => {
          if (counts[index] !== best) {
            return;
          }
          const winner = players.get(authorId);
          if (winner) {
            winner.score += 1;
          }
        });
      }
      return;
    }
    if (wager) {
      wager.finish();
      return;
    }
    if (hall) {
      for (const id of hall.scorers()) {
        const player = players.get(id);
        if (player) {
          player.score += 1;
        }
      }
      return;
    }
    if (kind === 'sing-emotion') {
      const [id] = performanceSingers ?? [];
      const singer = id ? players.get(id) : undefined;
      const { positive, negative } = emotionVoteTotals();
      if (singer && positive > negative) {
        singer.score += 1;
      }
      return;
    }
    if (
      kind === 'word-search' ||
      kind === 'seconds-auction' ||
      kind === 'music-bingo' ||
      kind === 'topic-blitz'
    ) {
      return;
    }
    if (kind === 'voice-volume') {
      const duration = deadline - startedAt;
      if (teamCount) {
        const [captain] = participants;
        if (!captain) {
          return;
        }
        const total = [...participants].reduce(
          (sum, id) => sum + volume.heldMs(id),
          0,
        );
        volumeTeamPoints = volumePoints(total / participants.size, duration);
        const player = players.get(captain);
        if (player) {
          player.score += volumeTeamPoints;
        }
      } else {
        for (const id of participants) {
          const player = players.get(id);
          if (player) {
            player.score += volumePoints(volume.heldMs(id), duration);
          }
        }
      }
      return;
    }
    const gapLine =
      line.split(/\r?\n/u).find((text) => text.includes('___')) ?? line;
    const sungLines =
      kind === 'sing-missing-word'
        ? [gapLine, prompt.line].flatMap((phrase) =>
            [answer, ...alternatives].map((word) =>
              normalize(phrase.replace('___', () => word)),
            ),
          )
        : [];
    for (const [playerId, submission] of answers) {
      const matches =
        usesAnswerChoices(kind) || usesOrderedAnswer(kind)
          ? submission.text === answer
          : isAccepted(questions[questionIndex], submission.text) ||
            sungLines.includes(normalize(submission.text));
      if (artistPairs) {
        const selected = submission.text.split(',');
        submission.points = artistPairs.filter(
          ({ artist }, index) =>
            matchArtists[Number(selected[index])] === artist,
        ).length;
      } else if (kind === 'song-pair') {
        const titles = new Set(
          submission.text.split('\n').map(wordSearchTitle),
        );
        submission.points = answer
          .split('\n')
          .filter((title) =>
            titleKeys(title).some((key) => titles.has(key)),
          ).length;
      } else if (kind === 'word-substitution') {
        submission.wordFound =
          submission.selectedWord === prompt.wrongWordIndex;
        submission.replacementCorrect = matches;
        submission.points = Number(submission.wordFound) + Number(matches);
      } else {
        submission.points = matches ? submission.award : 0;
      }
      const player = players.get(playerId);
      if (player) {
        player.score += submission.points;
      }
    }
  }

  // Баллы здесь выставляет механика раунда или выбор варианта, сверять текст не нужно.
  const unjudgedKinds = new Set<QuestionKind>([
    'word-search',
    'artist-match',
    'seconds-auction',
    'music-bingo',
    'topic-blitz',
    'voice-volume',
    'creative-line',
    'hall-answer',
    'final-wager',
    'sing-missing-word',
  ]);

  function isTextJudged({ kind = 'missing-word' }: GameQuestion) {
    return (
      !unjudgedKinds.has(kind) &&
      !usesStagedPerformance(kind) &&
      !usesAnswerChoices(kind) &&
      !usesOrderedAnswer(kind)
    );
  }

  function priceOf({ award }: Submission) {
    const { kind } = questions[questionIndex];
    return kind === 'word-substitution' || kind === 'song-pair' ? 2 : award;
  }

  function judgedAnswers(): JudgedAnswer[] {
    const { kind } = questions[questionIndex];
    const { line } = prompts[questionIndex];
    return [...answers].flatMap(([id, submission]) => {
      const player = players.get(id);
      const { selectedWord, points = 0, judged } = submission;
      const text = submission.text.replaceAll('\n', ', ');
      return player
        ? [
            {
              number: player.number,
              name: player.name,
              text:
                kind === 'word-substitution'
                  ? `${wordAt(line, selectedWord)} → ${text || '—'}`
                  : text,
              points,
              maxPoints: priceOf(submission),
              judged,
            },
          ]
        : [];
    });
  }

  function prepareAuctionClip() {
    if (auction?.current) {
      phase = 'audio-ready';
      deadline = 0;
    } else {
      reveal();
    }
  }

  function advanceBingoDraw() {
    if (!bingo || bingo.exhausted) {
      reveal();
      return;
    }
    bingo.nextDraw();
    phase = 'audio-ready';
    deadline = 0;
  }

  function advanceHallPhase(time = now()) {
    if (hall?.isSurvey && hall.hasResponses) {
      hall.openGuessing();
      startedAt = time;
      deadline = time + durationSeconds * 1000;
    } else {
      reveal();
    }
  }

  function closeWagers() {
    wager?.closeBets();
    phase = 'audio-ready';
    deadline = 0;
  }

  function refreshDeadline(time = now()) {
    if (phase !== 'answering' || time < deadline) {
      return;
    }
    if (wager?.stage === 'bet') {
      closeWagers();
      return;
    }
    if (hall) {
      advanceHallPhase(time);
      return;
    }
    if (bingo) {
      advanceBingoDraw();
      return;
    }
    if (auction) {
      if (auction.isBidding) {
        auction.closeBids();
      } else {
        auction.nextAttempt();
      }
      prepareAuctionClip();
      return;
    }
    if (questions[questionIndex].kind === 'creative-line' && !lineBallot) {
      openLineVoting(time);
    } else {
      reveal();
    }
  }

  function questionHints(time: number) {
    const { kind, hint, finalHint } = questions[questionIndex];
    const elapsed = time - startedAt;
    const duration = deadline - startedAt;
    if (kind === 'three-clues') {
      if (elapsed * 3 >= duration * 2) {
        return { hint, finalHint };
      }
      if (elapsed * 3 >= duration) {
        return { hint };
      }
    } else if (supportsTimedHint(kind) && elapsed * 2 >= duration) {
      return { hint };
    }
    return {};
  }

  function openAnswers() {
    const { kind, audioStartSeconds, audioEndSeconds } =
      questions[questionIndex];
    const team =
      kind === 'creative-line' ||
      kind === 'topic-blitz' ||
      kind === 'hall-answer'
        ? undefined
        : turns[currentRoundNumber() - 1];
    const answeringPlayers = [...players].filter(
      ([, player]) => !team || player.team === team,
    );
    participants = new Set(answeringPlayers.map(([id]) => id));
    if (usesPerformanceScore(kind) || karaokeGaps) {
      participants.clear();
    }
    if (kind === 'sing-emotion') {
      participants = new Set(players.keys());
      for (const id of performanceSingers ?? []) {
        participants.delete(id);
      }
    }
    if (usesLivePerformer(kind)) {
      const otherTeam = [...players].filter(([id]) => !participants.has(id));
      const candidates = otherTeam.length ? otherTeam : answeringPlayers;
      const [id, performer] =
        candidates.find(([, player]) => player.number > lastPerformerNumber) ??
        candidates[0];
      performerId = id;
      lastPerformerNumber = performer.number;
      participants.delete(id);
    }
    const seconds =
      kind !== 'sing-emotion' &&
      !answersAfterClip(kind) &&
      audioEndSeconds !== undefined &&
      audioStartSeconds !== undefined
        ? audioEndSeconds - audioStartSeconds
        : durationSeconds;
    karaokeGaps?.startAttempt();
    startedAt = now();
    deadline =
      startedAt +
      seconds * 1000 +
      (karaokeGaps ? karaokeRecognitionGraceMs : 0);
    phase = 'answering';
  }

  return {
    id,
    nextQuestion: () => questions[nextQuestionIndex()],
    finish(scope: 'round' | 'game', expectedQuestion: number) {
      if (
        phase === 'waiting' ||
        phase === 'finished' ||
        expectedQuestion !== questionIndex + 1
      ) {
        return false;
      }
      if (scope === 'game') {
        phase = 'finished';
        return true;
      }
      if (phase === 'round-ended') {
        return false;
      }
      phase =
        starts[currentRoundNumber()] === undefined ? 'finished' : 'round-ended';
      return true;
    },
    advance(expectedPhase: AdvancePhase, expectedQuestion: number) {
      refreshDeadline();
      if (phase !== expectedPhase || questionIndex + 1 !== expectedQuestion) {
        return false;
      }
      const nextIndex = nextQuestionIndex();
      const next = questions[nextIndex];
      if (
        (players.size === 0 &&
          (next ? !isKaraokeQuestion(next.kind) : !karaokeGaps)) ||
        (phase === 'revealed' &&
          ((blitz?.pending ?? 0) > 0 ||
            (usesPerformanceScore(questions[questionIndex]?.kind) &&
              performanceSingers &&
              performanceAwarded === undefined)))
      ) {
        return false;
      }
      if (!next) {
        phase = 'finished';
        return true;
      }
      if (
        players.size < 2 &&
        (usesLivePerformer(next.kind) ||
          next.kind === 'sing-emotion' ||
          next.kind === 'creative-line' ||
          (next.kind === 'hall-answer' && !next.hallVoteCounts))
      ) {
        return false;
      }
      const nextAuction =
        next.kind === 'seconds-auction'
          ? createSecondsAuction(players, teamCount)
          : undefined;
      if (nextAuction && nextAuction.entrantCount < 2) {
        return false;
      }
      if (usesStagedPerformance(next.kind)) {
        const team = turns[starts.indexOf(nextIndex)];
        const candidates = [...players].filter(
          ([, player]) => !team || player.team === team,
        );
        const singerCount = next.kind === 'karaoke-relay' ? 2 : 1;
        if (candidates.length < singerCount) {
          return false;
        }
        const first = (performanceStarts.get(team) ?? 0) % candidates.length;
        performanceSingers = Array.from(
          { length: singerCount },
          (_, seat) => candidates[(first + seat) % candidates.length][0],
        );
        performanceStarts.set(team, first + 1);
      } else {
        performanceSingers = undefined;
      }
      performanceAwarded = undefined;
      questionIndex = nextIndex;
      karaokeGaps = isKaraokeQuestion(next.kind)
        ? createKaraokeGaps(
            next.kind,
            next.line,
            next.audioStartSeconds,
            next.audioEndSeconds,
          )
        : undefined;
      auction = nextAuction;
      wager =
        next.kind === 'final-wager' ? createFinalWager(players) : undefined;
      hall =
        next.kind === 'hall-answer' && next.hallSongs
          ? createHallAnswer(players, next.hallSongs, next.hallVoteCounts)
          : undefined;
      blitz =
        next.kind === 'topic-blitz' ? createTopicBlitz(players) : undefined;
      bingo =
        next.kind === 'music-bingo' && next.bingoSongs
          ? createMusicBingo(players, next.bingoSongs, shuffle)
          : undefined;
      answers = new Map();
      lineBallot = undefined;
      lineVotes.clear();
      performerId = undefined;
      volume = createVolumeTracker();
      volumeTeamPoints = 0;
      const question = questions[questionIndex];
      matchArtists = question.artistPairs?.map(({ artist }) => artist) ?? [];
      shuffle(matchArtists);
      if (
        question.artistPairs?.every(
          ({ artist }, index) => artist === matchArtists[index],
        )
      ) {
        matchArtists = [...matchArtists.slice(1), matchArtists[0]];
      }
      foundWords.clear();
      wordSearch =
        question.kind === 'word-search'
          ? createWordSearch(question.answer.split('\n'))
          : undefined;
      choices = usesOrderedAnswer(question.kind)
        ? question.answer.split('\n')
        : [...(question.choices ?? [])];
      if (question.kind === 'song-moments') {
        choices = question.clips?.map((_, index) => songClipLabel(index)) ?? [];
      } else if (question.kind === 'odd-line') {
        choices = choices.filter((choice) => choice !== question.answer);
        choices.splice(randomInt(choices.length + 1), 0, question.answer);
      } else {
        shuffle(choices);
      }
      if (
        usesOrderedAnswer(question.kind) &&
        question.kind !== 'song-moments' &&
        choices.join('\n') === question.answer
      ) {
        choices = [...choices.slice(1), choices[0]];
      }
      introStep = 0;
      clipIndex = 0;
      if (auction || wager) {
        participants = new Set();
        startedAt = now();
        deadline =
          startedAt + (wager ? durationSeconds : auctionBiddingSeconds) * 1000;
        phase = 'answering';
      } else if (isAudioQuestion(question.kind)) {
        participants = new Set();
        deadline = 0;
        startedAt = 0;
        phase = 'audio-ready';
      } else {
        openAnswers();
      }
      return true;
    },

    startAudio(question: number, step?: number) {
      refreshDeadline();
      if (
        questionIndex < 0 ||
        question !== questionIndex + 1 ||
        !isAudioQuestion(questions[questionIndex].kind)
      ) {
        return false;
      }
      if (wager) {
        if (wager.stage === 'guess') {
          return true;
        }
        if (phase !== 'audio-ready' || wager.stage !== 'clip') {
          return false;
        }
        wager.openGuessing();
        startedAt = now();
        deadline = startedAt + durationSeconds * 1000;
        phase = 'answering';
        return true;
      }
      if (bingo) {
        if (step !== bingo.draw || bingo.clipIndex === undefined) {
          return false;
        }
        if (phase === 'answering') {
          return true;
        }
        if (phase !== 'audio-ready') {
          return false;
        }
        startedAt = now();
        deadline = startedAt + durationSeconds * 1000;
        phase = 'answering';
        return true;
      }
      if (auction) {
        if (!auction.current || step !== auction.current.attempt) {
          return false;
        }
        if (phase === 'answering') {
          return true;
        }
        if (phase !== 'audio-ready') {
          return false;
        }
        startedAt = now();
        deadline = startedAt + durationSeconds * 1000;
        phase = 'answering';
        return true;
      }
      if (questions[questionIndex].kind === 'intro-song') {
        if (step === undefined || !introStages[step]) {
          return false;
        }
        if (phase === 'answering') {
          if (step === introStep) {
            return true;
          }
          if (step !== introStep + 1) {
            return false;
          }
          introStep = step;
          return true;
        }
        if (step !== 0) {
          return false;
        }
      }
      const activeQuestion = questions[questionIndex];
      if (usesClipSequence(activeQuestion.kind)) {
        const clipCount = activeQuestion.clips?.length ?? 0;
        if (
          step === undefined ||
          !Number.isInteger(step) ||
          step < 0 ||
          step >= clipCount
        ) {
          return false;
        }
        if (phase !== 'audio-ready') {
          return phase === 'answering';
        }
        if (step < clipIndex) {
          return true;
        }
        if (step > clipIndex) {
          return false;
        }
        if (step < clipCount - 1) {
          clipIndex += 1;
          return true;
        }
      }
      if (phase === 'answering') {
        return true;
      }
      if (phase !== 'audio-ready') {
        return false;
      }
      openAnswers();
      return true;
    },

    restartKaraoke(question: number, attempt: number) {
      refreshDeadline();
      if (
        !karaokeGaps ||
        karaokeGaps.attempt !== attempt ||
        question !== questionIndex + 1 ||
        (phase !== 'answering' && phase !== 'revealed')
      ) {
        return false;
      }
      karaokeGaps.reset();
      deadline = 0;
      phase = 'audio-ready';
      return true;
    },

    skipAudio(question: number, step?: number) {
      if (
        phase !== 'audio-ready' ||
        question !== questionIndex + 1 ||
        (auction && step !== auction.current?.attempt) ||
        (bingo && step !== bingo.draw)
      ) {
        return false;
      }
      if (performanceSingers) {
        performanceAwarded = false;
      }
      reveal();
      return true;
    },

    submitKaraokeTranscript(question: number, text: string, attempt = 1) {
      const time = now();
      refreshDeadline(time);
      if (
        !karaokeGaps ||
        karaokeGaps.attempt !== attempt ||
        phase !== 'answering' ||
        question !== questionIndex + 1
      ) {
        return false;
      }
      karaokeGaps.countTranscript(text, time - startedAt);
      return true;
    },

    placeWager(playerId: string, question: number, stake: number) {
      refreshDeadline();
      if (
        !wager ||
        wager.stage !== 'bet' ||
        question !== questionIndex + 1 ||
        !wager.bet(playerId, stake)
      ) {
        return false;
      }
      if (wager.complete) {
        closeWagers();
      }
      return true;
    },

    chooseHallAnswer(
      playerId: string,
      question: number,
      stage: HallStage,
      option: number,
    ) {
      const time = now();
      refreshDeadline(time);
      if (
        !hall ||
        phase !== 'answering' ||
        question !== questionIndex + 1 ||
        !hall.choose(playerId, stage, option)
      ) {
        return false;
      }
      if (hall.complete) {
        advanceHallPhase(time);
      }
      return true;
    },

    // «Засчитать» даёт полную цену ответа, «Отклонить» — ноль; прежний балл снимается.
    judgeAnswer(playerNumber: number, question: number, counted: boolean) {
      refreshDeadline();
      if (
        phase !== 'revealed' ||
        question !== questionIndex + 1 ||
        !isTextJudged(questions[questionIndex])
      ) {
        return false;
      }
      for (const [id, submission] of answers) {
        const player = players.get(id);
        if (player?.number === playerNumber) {
          const points = counted ? priceOf(submission) : 0;
          player.score += points - (submission.points ?? 0);
          submission.points = points;
          submission.judged = counted;
          return true;
        }
      }
      return false;
    },

    reviewBlitz(question: number, responseId: number, accepted: boolean) {
      refreshDeadline();
      if (!blitz || phase !== 'revealed' || question !== questionIndex + 1) {
        return false;
      }
      const playerId = blitz.review(responseId, accepted);
      if (!playerId) {
        return false;
      }
      const player = players.get(playerId);
      if (accepted && player) {
        player.score += 1;
      }
      return true;
    },

    scorePerformance(question: number, awarded: boolean) {
      refreshDeadline();
      if (
        phase !== 'revealed' ||
        question !== questionIndex + 1 ||
        !performanceSingers ||
        !usesPerformanceScore(questions[questionIndex].kind) ||
        performanceAwarded !== undefined
      ) {
        return false;
      }
      performanceAwarded = awarded;
      if (awarded) {
        for (const id of performanceSingers) {
          const player = players.get(id);
          if (player) {
            player.score += 1;
          }
        }
      }
      return true;
    },

    sampleVolume(playerId: string, question: number, level: number) {
      const time = now();
      refreshDeadline(time);
      if (
        phase !== 'answering' ||
        question !== questionIndex + 1 ||
        questions[questionIndex].kind !== 'voice-volume' ||
        !participants.has(playerId)
      ) {
        return false;
      }
      return volume.sample(
        playerId,
        level,
        time - startedAt,
        deadline - startedAt,
      );
    },

    markBingo(playerId: string, question: number, draw: number, cell: number) {
      refreshDeadline();
      const player = players.get(playerId);
      if (
        !bingo ||
        !player ||
        question !== questionIndex + 1 ||
        draw !== bingo.draw ||
        !bingo.mark(playerId, cell, phase === 'answering')
      ) {
        return false;
      }
      if (bingo.hasWinner) {
        player.score += 1;
        reveal();
      } else if (bingo.allMarked) {
        advanceBingoDraw();
      }
      return true;
    },

    bidForSeconds(playerId: string, question: number, seconds: number) {
      refreshDeadline();
      if (!auction || question !== questionIndex + 1) {
        return false;
      }
      if (auction.ownBid(playerId) === seconds) {
        return true;
      }
      if (
        phase !== 'answering' ||
        !auction.isBidding ||
        !auction.submitBid(playerId, seconds)
      ) {
        return false;
      }
      if (auction.bidCount === auction.entrantCount) {
        auction.closeBids();
        prepareAuctionClip();
      }
      return true;
    },

    voteForLine(playerId: string, question: number, index: number) {
      refreshDeadline();
      if (
        question !== questionIndex + 1 ||
        !participants.has(playerId) ||
        !Number.isInteger(index) ||
        !lineBallot?.[index] ||
        lineBallot[index].authorId === playerId
      ) {
        return false;
      }
      if (lineVotes.has(playerId)) {
        return lineVotes.get(playerId) === index;
      }
      if (phase !== 'answering') {
        return false;
      }
      lineVotes.set(playerId, index);
      if (lineVotes.size === participants.size) {
        reveal();
      }
      return true;
    },

    submit(
      playerId: string,
      question: number,
      text: string,
      selectedWord?: number,
      auctionAttempt?: number,
    ) {
      const time = now();
      refreshDeadline(time);
      if (auction) {
        const current = auction.current;
        const player = players.get(playerId);
        if (
          !current ||
          !player ||
          question !== questionIndex + 1 ||
          phase !== 'answering' ||
          current.attempt !== auctionAttempt ||
          !auction.canGuess(playerId) ||
          !text.trim()
        ) {
          return false;
        }
        if (isAccepted(questions[questionIndex], text)) {
          player.score += 1;
          auction.declareWinner();
          reveal();
        } else {
          auction.nextAttempt();
          prepareAuctionClip();
        }
        return true;
      }
      if (wager) {
        if (
          phase !== 'answering' ||
          wager.stage !== 'guess' ||
          question !== questionIndex + 1 ||
          !text.trim()
        ) {
          return false;
        }
        const correct = isAccepted(questions[questionIndex], text);
        if (!wager.guess(playerId, correct)) {
          return false;
        }
        if (wager.complete) {
          reveal();
        }
        return true;
      }
      if (hall) {
        return false;
      }
      if (blitz) {
        return (
          phase === 'answering' &&
          question === questionIndex + 1 &&
          blitz.submit(playerId, text)
        );
      }
      if (question !== questionIndex + 1 || !participants.has(playerId)) {
        return false;
      }
      if (answers.has(playerId)) {
        return true;
      }
      if (phase !== 'answering') {
        return false;
      }
      if (questions[questionIndex].kind === 'voice-volume') {
        return false;
      }
      if (questions[questionIndex].kind === 'creative-line') {
        if (
          lineBallot ||
          !text.trim() ||
          text.length > maxCreativeLineLength ||
          /[\p{Cc}\p{Zl}\p{Zp}]/u.test(text)
        ) {
          return false;
        }
        answers.set(playerId, { text: text.trim(), award: 0 });
        if (answers.size === participants.size) {
          openLineVoting(time);
        }
        return true;
      }
      if (questions[questionIndex].kind === 'sing-emotion') {
        if (!emotionVotes.some((vote) => vote === text)) {
          return false;
        }
        answers.set(playerId, { text, award: 0 });
        if (answers.size === participants.size) {
          reveal();
        }
        return true;
      }
      if (teamCount && answers.size) {
        return false;
      }
      if (
        questions[questionIndex].kind === 'word-substitution' &&
        !wordAt(prompts[questionIndex].line, selectedWord)
      ) {
        return false;
      }
      const kind = questions[questionIndex].kind;
      if (wordSearch) {
        const match = findWordSearchMatch(wordSearch, text);
        const player = players.get(playerId);
        if (!match || !player) {
          return false;
        }
        const team = turns[currentRoundNumber() - 1];
        const scope = team ?? playerId;
        const found = foundWords.get(scope) ?? [];
        if (found.some(({ title }) => title === match.title)) {
          return true;
        }
        found.push(match);
        foundWords.set(scope, found);
        player.score += 1;
        const total = wordSearch.words.size;
        if (
          found.length === total &&
          (team ||
            [...participants].every(
              (id) => foundWords.get(id)?.length === total,
            ))
        ) {
          reveal();
        }
        return true;
      }
      if (usesAnswerChoices(kind) && !choices.includes(text)) {
        return false;
      }
      if (kind === 'artist-match') {
        const selected = text.split(',');
        if (
          selected.length !== matchArtists.length ||
          new Set(selected).size !== matchArtists.length ||
          selected.some(
            (index) =>
              !matchArtists.some((_, position) => String(position) === index),
          )
        ) {
          return false;
        }
      }
      if (kind === 'song-pair') {
        const titles = text.split('\n');
        if (
          titles.length > 2 ||
          !titles.some((title) => wordSearchTitle(title)) ||
          titles.some((title) => title.trim().length > maxSongTitleLength)
        ) {
          return false;
        }
      }
      if (usesOrderedAnswer(kind)) {
        const orderedLines = text.split('\n');
        if (
          orderedLines.length !== choices.length ||
          !choices.every((line) => orderedLines.includes(line))
        ) {
          return false;
        }
      }
      const { hint, finalHint } = questionHints(time);
      let award = 1;
      if (kind === 'intro-song') {
        award = introStages[introStep].points;
      } else if (kind === 'three-clues') {
        award = 3 - Number(Boolean(hint)) - Number(Boolean(finalHint));
      } else if (supportsTimedHint(kind) && !hint) {
        award = 2;
      }
      answers.set(playerId, { text, award, selectedWord });
      if (
        (teamCount || answers.size === participants.size) &&
        (answersAfterClip(kind) ||
          questions[questionIndex].audioEndSeconds === undefined)
      ) {
        reveal();
      }
      return true;
    },

    view(playerId?: string): RoundView {
      const time = now();
      refreshDeadline(time);
      const activeQuestion = questions[Math.max(questionIndex, 0)];
      const roundNumber = currentRoundNumber();
      const start = starts[roundNumber - 1];
      const end = starts[roundNumber] ?? questions.length;
      const position = {
        id,
        total: questions.length,
        question: questionIndex + 1,
        kind: activeQuestion.kind ?? 'missing-word',
        roundNumber,
        roundCount: starts.length,
        roundQuestion: questionIndex < 0 ? 0 : questionIndex - start + 1,
        roundQuestionCount: end - start,
        roundEnd: phase === 'round-ended' || questionIndex + 1 === end,
        ...(karaokeGaps && {
          karaokeGaps: karaokeGaps.view(
            phase === 'revealed' || phase === 'finished',
          ),
        }),
      };
      if (phase === 'round-ended' || phase === 'finished') {
        return { ...position, phase };
      }
      const isVolume = activeQuestion.kind === 'voice-volume';
      const volumeDurationMs =
        ((activeQuestion.audioEndSeconds ?? durationSeconds) -
          (activeQuestion.audioStartSeconds ?? 0)) *
        1000;
      const isCreativeLine = activeQuestion.kind === 'creative-line';
      const activeTeam =
        isCreativeLine || auction || bingo || blitz || hall || wager
          ? undefined
          : turns[roundNumber - 1];
      const [firstSinger, secondSinger] = performanceSingers ?? [];
      const isEmotion = activeQuestion.kind === 'sing-emotion';
      const emotion: RoundPosition['emotion'] =
        firstSinger !== undefined && isEmotion
          ? {
              singer: players.get(firstSinger)?.name ?? '',
              isSinger: playerId === firstSinger,
              song: activeQuestion.answer,
              artist: activeQuestion.songArtist,
              ...(phase === 'revealed' && { votes: emotionVoteTotals() }),
            }
          : undefined;
      let creativeLine: CreativeLineView | undefined;
      if (isCreativeLine) {
        const { counts, best } = lineVoteTotals();
        creativeLine = {
          song: activeQuestion.answer,
          artist: activeQuestion.songArtist,
          ...(phase === 'revealed' || lineBallot
            ? {
                ballot: (lineBallot ?? []).map(({ authorId, text }, index) => ({
                  text,
                  ...(playerId === authorId && { own: true as const }),
                  ...(phase === 'revealed' && {
                    result: {
                      author: players.get(authorId)?.name ?? '',
                      votes: counts[index],
                      winner: best > 0 && counts[index] === best,
                    },
                  }),
                })),
              }
            : {}),
        };
      }
      const freeze: RoundPosition['freeze'] =
        firstSinger !== undefined && activeQuestion.kind === 'sing-freeze'
          ? {
              singer: players.get(firstSinger)?.name ?? '',
              isSinger: playerId === firstSinger,
              stage:
                phase === 'answering'
                  ? singFreezeStage(time - startedAt, deadline - startedAt)
                  : 'sing',
              awarded: performanceAwarded,
              song: activeQuestion.answer,
              artist: activeQuestion.songArtist,
            }
          : undefined;
      const relayTurn =
        performanceSingers && playerId
          ? performanceSingers.indexOf(playerId)
          : -1;
      const handoffAt =
        phase === 'answering' ? (startedAt + deadline) / 2 : undefined;
      const relay: RoundPosition['relay'] =
        firstSinger !== undefined && secondSinger !== undefined
          ? {
              singers: [
                players.get(firstSinger)?.name ?? '',
                players.get(secondSinger)?.name ?? '',
              ],
              active: handoffAt !== undefined && time >= handoffAt ? 1 : 0,
              handoffAt,
              ...(relayTurn === 0 || relayTurn === 1
                ? { yourTurn: relayTurn }
                : {}),
              awarded: performanceAwarded,
              song: activeQuestion.answer,
              artist: activeQuestion.songArtist,
            }
          : undefined;
      let auctionView: SecondsAuctionView | undefined;
      if (auction) {
        let stage: SecondsAuctionView['stage'] = 'result';
        if (phase === 'audio-ready') {
          stage = 'clip';
        }
        if (phase === 'answering') {
          stage = auction.isBidding ? 'bidding' : 'guess';
        }
        auctionView = {
          stage,
          bidCount: auction.bidCount,
          entrantCount: auction.entrantCount,
          current: auction.current,
          winner: auction.winner,
          ...(playerId && {
            ownBid: auction.ownBid(playerId),
            ...(stage === 'bidding' &&
              auction.canBid(playerId) && { canBid: true as const }),
          }),
        };
      }
      const bingoView = bingo?.view(playerId, phase === 'answering');
      const blitzView = blitz?.view(playerId, phase === 'revealed');
      if (blitzView && phase === 'revealed' && !playerId) {
        blitzView.examples = activeQuestion.blitzExamples;
      }
      const wagerView = wager?.view(playerId);
      const state = {
        ...position,
        ...(wagerView && { wager: wagerView }),
        ...(hall && {
          hall: hall.view(playerId, phase === 'revealed'),
        }),
        ...(activeQuestion.kind === 'hall-answer' &&
          !activeQuestion.hallVoteCounts && {
            hallNeedsAudience: true as const,
          }),
        ...(blitzView && { blitz: blitzView }),
        ...(bingoView && { bingo: bingoView }),
        ...(auctionView && { auction: auctionView }),
        ...(creativeLine && { creativeLine }),
        ...(emotion && { emotion }),
        ...(freeze && { freeze }),
        ...(relay && { relay }),
        ...(activeTeam && { activeTeam }),
        ...(isVolume && { volumeDurationMs }),
        ...(activeQuestion.songSection && {
          songSection: activeQuestion.songSection,
        }),
        ...(phase !== 'waiting' &&
          phase !== 'revealed' &&
          showsSongCreditsDuringPlay(activeQuestion.kind) && {
            ...(activeQuestion.songTitle && {
              songTitle: activeQuestion.songTitle,
            }),
            ...(activeQuestion.songArtist && {
              songArtist: activeQuestion.songArtist,
            }),
          }),
        ...(activeQuestion.kind === 'intro-song' && { introStep }),
        ...(usesClipSequence(activeQuestion.kind) && {
          clipIndex: bingo?.clipIndex ?? clipIndex,
        }),
      };
      if (phase === 'waiting') {
        return { ...state, phase };
      }
      const prompt = karaokeGaps
        ? { line: '', wrongWordIndex: undefined }
        : prompts[questionIndex];
      if (phase === 'audio-ready') {
        return { ...state, phase, line: prompt.line };
      }
      const performer = performerId ? players.get(performerId) : undefined;
      const isPerformer = performerId !== undefined && playerId === performerId;
      const totalWords = wordSearch?.words.size ?? 0;
      const playerWords =
        playerId && participants.has(playerId)
          ? (foundWords.get(activeTeam ?? playerId) ?? [])
          : [];
      const completedSearches = wordSearch
        ? [...foundWords.values()].filter(
            (matches) => matches.length === totalWords,
          ).length
        : 0;
      let submission = playerId ? answers.get(playerId) : undefined;
      if (
        !isEmotion &&
        activeTeam &&
        playerId &&
        players.get(playerId)?.team === activeTeam
      ) {
        submission = answers.values().next().value;
      }
      const progress = {
        ...state,
        line: prompt.line,
        deadline,
        serverTime: time,
        eligible:
          playerId !== undefined &&
          (wagerView
            ? wagerView.stage === 'guess' && wagerView.canSubmit === true
            : auction
              ? auction.canGuess(playerId)
              : participants.has(playerId)),
        submitted: wordSearch
          ? playerWords.length === totalWords
          : isCreativeLine && lineBallot
            ? Boolean(playerId && lineVotes.has(playerId))
            : Boolean(submission),
        answeredCount: wordSearch
          ? completedSearches
          : isCreativeLine && lineBallot
            ? lineVotes.size
            : answers.size,
        participantCount:
          activeTeam && !isEmotion
            ? Math.min(1, participants.size)
            : participants.size,
        hasHint:
          supportsTimedHint(activeQuestion.kind) &&
          Boolean(activeQuestion.hint),
        ...(performer && { performerName: performer.name }),
        ...(activeQuestion.imageId && { imageId: activeQuestion.imageId }),
        ...(activeQuestion.songGroup && {
          songGroup: activeQuestion.songGroup,
        }),
        ...(wordSearch && {
          wordSearch: {
            cells: wordSearch.cells,
            total: totalWords,
            found: playerWords,
          },
        }),
        ...(isPerformer && { isPerformer: true as const }),
        ...(isVolume && playerId && { volumeHeldMs: volume.heldMs(playerId) }),
      };
      if (phase === 'answering') {
        return {
          ...progress,
          phase,
          ...questionHints(time),
          ...(isPerformer && {
            songToAct: activeQuestion.answer,
            artistToAct: activeQuestion.songArtist,
          }),
          ...(choices.length && { choices }),
          ...(isEmotion && { choices: emotionVotes }),
          ...(activeQuestion.artistPairs && {
            artistMatch: {
              titles: activeQuestion.artistPairs.map(({ title }) => title),
              artists: matchArtists,
            },
          }),
        };
      }
      const timeline = activeQuestion.timeline;
      return {
        ...progress,
        phase,
        answer: activeQuestion.answer,
        ...(activeQuestion.songArtist && {
          songArtist: activeQuestion.songArtist,
        }),
        ...(activeQuestion.explanation && {
          explanation: activeQuestion.explanation,
        }),
        ...(timeline && {
          timeline: activeQuestion.answer
            .split('\n')
            .map((recording, index) => ({
              recording,
              year: timeline[index].year,
            })),
        }),
        ...(activeQuestion.artistPairs && {
          artistPairs: activeQuestion.artistPairs,
        }),
        ...(activeQuestion.songTitle && {
          songTitle: activeQuestion.songTitle,
        }),
        ...(activeQuestion.releaseYear !== undefined && {
          releaseYear: activeQuestion.releaseYear,
        }),
        ...(activeQuestion.recordingArtists && {
          recordingArtists: activeQuestion.recordingArtists,
        }),
        alternatives: activeQuestion.alternatives ?? [],
        ...(playerId === undefined &&
          isTextJudged(activeQuestion) && { answers: judgedAnswers() }),
        judged: submission?.judged,
        correct: submission && Boolean(submission.points),
        points: wordSearch
          ? playerId && participants.has(playerId)
            ? playerWords.length
            : undefined
          : isVolume && playerId && participants.has(playerId)
            ? teamCount
              ? volumeTeamPoints
              : volumePoints(volume.heldMs(playerId), volumeDurationMs)
            : submission?.points,
        ...(activeQuestion.kind === 'word-substitution' && {
          wrongWordIndex: prompt.wrongWordIndex,
          wordFound: submission?.wordFound,
          replacementCorrect: submission?.replacementCorrect,
        }),
      };
    },
  };
}
