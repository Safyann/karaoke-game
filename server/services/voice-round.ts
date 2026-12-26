import { randomInt, randomUUID } from 'node:crypto';
import type { GameTheme, QuestionKind } from '../models/game-themes.ts';
import { isAudioQuestion, roundStarts } from '../models/game-themes.ts';
import { introStages } from '../../shared/game/intro-stages.ts';
import { splitWordParts, wordAt } from '../../shared/game/word-parts.ts';
import type { SongSection } from '../../shared/game/song-section.ts';
import { planTeamTurns } from './team-turns.ts';
import { createVolumeTracker } from './volume-tracker.ts';
import { volumePoints } from '../../shared/game/voice-volume.ts';

export interface Player {
  number: number;
  name: string;
  score: number;
  team?: number;
}

type RoundPhase =
  'waiting' | 'audio-ready' | 'answering' | 'revealed' | 'finished';

interface Submission {
  text: string;
  award: number;
  selectedWord?: number;
  points?: number;
  wordFound?: boolean;
  replacementCorrect?: boolean;
}

interface RoundPosition {
  id: string;
  total: number;
  question: number;
  kind: QuestionKind;
  introStep?: number;
  roundNumber: number;
  roundCount: number;
  roundQuestion: number;
  roundQuestionCount: number;
  roundEnd: boolean;
  songSection?: SongSection;
  activeTeam?: number;
  volumeDurationMs?: number;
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
  hasHint: boolean;
  choices?: readonly string[];
  volumeHeldMs?: number;
}

type RoundView =
  | (RoundPosition & { phase: 'waiting' | 'finished' })
  | (RoundPosition & { phase: 'audio-ready'; line: string })
  | (QuestionProgress & { phase: 'answering' })
  | (QuestionProgress & {
      phase: 'revealed';
      answer: string;
      alternatives: readonly string[];
      correct?: boolean;
      points?: number;
      wrongWordIndex?: number;
      wordFound?: boolean;
      replacementCorrect?: boolean;
    });

function normalize(answer: string) {
  return answer
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .trim()
    .replace(/[.!?…]+$/u, '')
    .trimEnd()
    .replace(/\s+/gu, ' ');
}

function normalizeSungLine(line: string) {
  return normalize(
    splitWordParts(line)
      .filter(({ wordIndex }) => wordIndex !== undefined)
      .map(({ text }) => text)
      .join(' '),
  );
}

export function createVoiceRound(
  players: Map<string, Player>,
  questions: GameTheme['questions'],
  now: () => number = Date.now,
  durationSeconds = 30,
  teamCount = 0,
) {
  const id = randomUUID();
  const starts = roundStarts(questions);
  const { turns } = planTeamTurns(questions, teamCount);
  let phase: RoundPhase = 'waiting';
  let questionIndex = -1;
  let deadline = 0;
  let startedAt = 0;
  let introStep = 0;
  let participants = new Set<string>();
  let answers = new Map<string, Submission>();
  let choices: string[] = [];
  let volume = createVolumeTracker();
  let volumeTeamPoints = 0;

  function currentRoundNumber() {
    return starts.filter((start) => start <= Math.max(0, questionIndex)).length;
  }

  function reveal() {
    phase = 'revealed';
    const {
      answer,
      alternatives = [],
      kind,
      line,
      wrongWordIndex,
    } = questions[questionIndex];
    if (kind === 'voice-volume') {
      const duration = deadline - startedAt;
      if (teamCount) {
        const [captain] = participants;
        if (!captain) return;
        const total = [...participants].reduce(
          (sum, id) => sum + volume.heldMs(id),
          0,
        );
        volumeTeamPoints = volumePoints(total / participants.size, duration);
        const player = players.get(captain);
        if (player) player.score += volumeTeamPoints;
      } else {
        for (const id of participants) {
          const player = players.get(id);
          if (player) player.score += volumePoints(volume.heldMs(id), duration);
        }
      }
      return;
    }
    const accepted = [answer, ...alternatives].map(normalize);
    const gapLine =
      line.split(/\r?\n/u).find((text) => text.includes('___')) ?? line;
    const sungLines =
      kind === 'sing-missing-word'
        ? [answer, ...alternatives].map((word) =>
            normalizeSungLine(gapLine.replace('___', () => word)),
          )
        : [];
    for (const [playerId, submission] of answers) {
      const matches =
        kind === 'finish-chorus'
          ? submission.text === answer
          : accepted.includes(normalize(submission.text)) ||
            (sungLines.length > 0 &&
              sungLines.includes(normalizeSungLine(submission.text)));
      if (kind === 'word-substitution') {
        submission.wordFound = submission.selectedWord === wrongWordIndex;
        submission.replacementCorrect = matches;
        submission.points = Number(submission.wordFound) + Number(matches);
      } else {
        submission.points = matches ? submission.award : 0;
      }
      const player = players.get(playerId);
      if (player) player.score += submission.points;
    }
  }

  function refreshDeadline(time = now()) {
    if (phase === 'answering' && time >= deadline) reveal();
  }

  function questionHint(time: number) {
    const question = questions[questionIndex];
    if (
      question.kind === 'emoji-song' &&
      time >= deadline - durationSeconds * 500
    )
      return question.hint;
    return undefined;
  }

  function openAnswers() {
    const team = turns[currentRoundNumber() - 1];
    participants = new Set(
      [...players]
        .filter(([, player]) => !team || player.team === team)
        .map(([id]) => id),
    );
    const { kind, audioStartSeconds, audioEndSeconds } =
      questions[questionIndex];
    const seconds =
      kind !== 'finish-chorus' &&
      audioEndSeconds !== undefined &&
      audioStartSeconds !== undefined
        ? audioEndSeconds - audioStartSeconds
        : durationSeconds;
    startedAt = now();
    deadline = startedAt + seconds * 1000;
    phase = 'answering';
  }

  return {
    id,
    advance(expectedPhase: 'waiting' | 'revealed', expectedQuestion: number) {
      refreshDeadline();
      if (phase !== expectedPhase || questionIndex + 1 !== expectedQuestion)
        return false;
      if (players.size === 0) return false;
      if (questionIndex === questions.length - 1) {
        phase = 'finished';
        return true;
      }
      questionIndex += 1;
      answers = new Map();
      volume = createVolumeTracker();
      volumeTeamPoints = 0;
      choices = [...(questions[questionIndex].choices ?? [])];
      for (let index = choices.length - 1; index > 0; index -= 1) {
        const other = randomInt(index + 1);
        [choices[index], choices[other]] = [choices[other], choices[index]];
      }
      introStep = 0;
      if (isAudioQuestion(questions[questionIndex].kind)) {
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
      )
        return false;
      if (questions[questionIndex].kind === 'intro-song') {
        if (step === undefined || !introStages[step]) return false;
        if (phase === 'answering') {
          if (step === introStep) return true;
          if (step !== introStep + 1) return false;
          introStep = step;
          return true;
        }
        if (step !== 0) return false;
      }
      if (phase === 'answering') return true;
      if (phase !== 'audio-ready') return false;
      openAnswers();
      return true;
    },

    skipAudio(question: number) {
      if (phase !== 'audio-ready' || question !== questionIndex + 1)
        return false;
      reveal();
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
      )
        return false;
      return volume.sample(
        playerId,
        level,
        time - startedAt,
        deadline - startedAt,
      );
    },

    submit(
      playerId: string,
      question: number,
      text: string,
      selectedWord?: number,
    ) {
      const time = now();
      refreshDeadline(time);
      if (question !== questionIndex + 1 || !participants.has(playerId))
        return false;
      if (answers.has(playerId)) return true;
      if (phase !== 'answering') return false;
      if (questions[questionIndex].kind === 'voice-volume') return false;
      if (teamCount && answers.size) return false;
      if (
        questions[questionIndex].kind === 'word-substitution' &&
        !wordAt(questions[questionIndex].line, selectedWord)
      )
        return false;
      const kind = questions[questionIndex].kind;
      if (kind === 'finish-chorus' && !choices.includes(text)) return false;
      const award =
        kind === 'intro-song'
          ? introStages[introStep].points
          : kind === 'emoji-song' && !questionHint(time)
            ? 2
            : 1;
      answers.set(playerId, { text, award, selectedWord });
      if (
        (teamCount || answers.size === participants.size) &&
        (kind === 'finish-chorus' ||
          questions[questionIndex].audioEndSeconds === undefined)
      )
        reveal();
      return true;
    },

    view(playerId?: string): RoundView {
      const time = now();
      refreshDeadline(time);
      const activeQuestion = questions[Math.max(questionIndex, 0)];
      const isVolume = activeQuestion.kind === 'voice-volume';
      const volumeDurationMs =
        ((activeQuestion.audioEndSeconds ?? durationSeconds) -
          (activeQuestion.audioStartSeconds ?? 0)) *
        1000;
      const roundNumber = currentRoundNumber();
      const activeTeam = turns[roundNumber - 1];
      const start = starts[roundNumber - 1];
      const end = starts[roundNumber] ?? questions.length;
      const state = {
        id,
        total: questions.length,
        question: questionIndex + 1,
        kind: activeQuestion.kind ?? 'missing-word',
        roundNumber,
        roundCount: starts.length,
        roundQuestion: questionIndex < 0 ? 0 : questionIndex - start + 1,
        roundQuestionCount: end - start,
        roundEnd: questionIndex + 1 === end,
        ...(activeTeam && { activeTeam }),
        ...(isVolume && { volumeDurationMs }),
        ...(activeQuestion.songSection && {
          songSection: activeQuestion.songSection,
        }),
        ...(activeQuestion.kind === 'intro-song' && { introStep }),
      };
      if (phase === 'waiting' || phase === 'finished')
        return { ...state, phase };
      if (phase === 'audio-ready')
        return { ...state, phase, line: activeQuestion.line };
      let submission = playerId ? answers.get(playerId) : undefined;
      if (
        activeTeam &&
        playerId &&
        players.get(playerId)?.team === activeTeam
      ) {
        submission = answers.values().next().value;
      }
      const progress = {
        ...state,
        line: activeQuestion.line,
        deadline,
        serverTime: time,
        eligible: playerId !== undefined && participants.has(playerId),
        submitted: Boolean(submission),
        answeredCount: answers.size,
        participantCount: activeTeam
          ? Math.min(1, participants.size)
          : participants.size,
        hasHint:
          activeQuestion.kind === 'emoji-song' && Boolean(activeQuestion.hint),
        ...(isVolume && playerId && { volumeHeldMs: volume.heldMs(playerId) }),
      };
      if (phase === 'answering')
        return {
          ...progress,
          phase,
          hint: questionHint(time),
          ...(choices.length && { choices }),
        };
      return {
        ...progress,
        phase,
        answer: activeQuestion.answer,
        alternatives: activeQuestion.alternatives ?? [],
        correct: submission && Boolean(submission.points),
        points:
          isVolume && playerId && participants.has(playerId)
            ? teamCount
              ? volumeTeamPoints
              : volumePoints(volume.heldMs(playerId), volumeDurationMs)
            : submission?.points,
        ...(activeQuestion.kind === 'word-substitution' && {
          wrongWordIndex: activeQuestion.wrongWordIndex,
          wordFound: submission?.wordFound,
          replacementCorrect: submission?.replacementCorrect,
        }),
      };
    },
  };
}
