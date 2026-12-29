import type { KaraokeQuestionKind } from './karaoke-gaps.ts';

export type QuestionKind =
  | 'missing-word'
  | 'sing-missing-word'
  | KaraokeQuestionKind
  | 'emoji-song'
  | 'song-paraphrase'
  | 'guess-song-line'
  | 'three-clues'
  | 'pantomime'
  | 'hum-song'
  | 'karaoke-relay'
  | 'sing-freeze'
  | 'sing-emotion'
  | 'creative-line'
  | 'picture-song'
  | 'word-search'
  | 'artist-match'
  | 'song-common'
  | 'backing-track'
  | 'word-substitution'
  | 'intro-song'
  | 'seconds-auction'
  | 'music-bingo'
  | 'topic-blitz'
  | 'hall-answer'
  | 'final-wager'
  | 'chorus-song'
  | 'voice-only'
  | 'song-pair'
  | 'original-cover'
  | 'song-moments'
  | 'finish-chorus'
  | 'guess-artist'
  | 'guess-decade'
  | 'guess-film'
  | 'next-line'
  | 'reorder-lines'
  | 'song-timeline'
  | 'odd-line'
  | 'voice-volume';

export function supportsTimedHint(kind: QuestionKind | undefined) {
  return (
    kind === 'emoji-song' ||
    kind === 'song-paraphrase' ||
    kind === 'guess-song-line' ||
    kind === 'three-clues'
  );
}

export function usesOrderedAnswer(kind: QuestionKind | undefined) {
  return (
    kind === 'reorder-lines' ||
    kind === 'song-moments' ||
    kind === 'song-timeline'
  );
}

export function usesLivePerformer(kind: QuestionKind | undefined) {
  return kind === 'pantomime' || kind === 'hum-song';
}

export function usesAnswerChoices(kind: QuestionKind | undefined) {
  return (
    kind === 'finish-chorus' ||
    kind === 'next-line' ||
    kind === 'guess-artist' ||
    kind === 'guess-decade' ||
    kind === 'guess-film' ||
    kind === 'song-common' ||
    kind === 'odd-line'
  );
}

export function answersAfterClip(kind: QuestionKind | undefined) {
  return (
    kind === 'finish-chorus' ||
    kind === 'guess-artist' ||
    kind === 'guess-decade' ||
    kind === 'guess-film' ||
    kind === 'chorus-song' ||
    kind === 'voice-only' ||
    kind === 'creative-line' ||
    kind === 'final-wager' ||
    usesClipSequence(kind)
  );
}

export function usesClipSequence(
  kind: unknown,
): kind is 'song-pair' | 'original-cover' | 'song-moments' | 'music-bingo' {
  return (
    kind === 'song-pair' ||
    kind === 'original-cover' ||
    kind === 'song-moments' ||
    kind === 'music-bingo'
  );
}

export function usesPerformanceScore(
  kind: unknown,
): kind is 'karaoke-relay' | 'sing-freeze' {
  return kind === 'karaoke-relay' || kind === 'sing-freeze';
}

export function usesStagedPerformance(
  kind: unknown,
): kind is 'karaoke-relay' | 'sing-freeze' | 'sing-emotion' {
  return usesPerformanceScore(kind) || kind === 'sing-emotion';
}

export function usesSongRecording(kind: QuestionKind | undefined) {
  return (
    kind === 'intro-song' ||
    kind === 'seconds-auction' ||
    usesStagedPerformance(kind) ||
    (!usesClipSequence(kind) && answersAfterClip(kind))
  );
}
