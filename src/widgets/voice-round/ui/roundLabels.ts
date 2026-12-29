import type { Round } from '../../../entities/room';
import {
  isKaraokeQuestion,
  karaokeQuestionTitles,
} from '../../../../shared/game/karaoke-gaps';

export function roundProgress(round: Round) {
  if ((round.roundCount ?? 0) > 1) {
    return `Раунд ${round.roundNumber} из ${round.roundCount} · Задание ${round.roundQuestion} из ${round.roundQuestionCount}`;
  }
  return `Задание ${round.question} из ${round.total}`;
}

export function roundTitle(round: Round) {
  if (isKaraokeQuestion(round.kind)) {
    return karaokeQuestionTitles[round.kind];
  }
  if (round.kind === 'intro-song') {
    return 'Угадай по вступлению';
  }
  if (round.kind === 'seconds-auction') {
    return 'Аукцион секунд';
  }
  if (round.kind === 'music-bingo') {
    return 'Музыкальное бинго';
  }
  if (round.kind === 'topic-blitz') {
    return 'Блиц по теме';
  }
  if (round.kind === 'hall-answer') {
    return 'Угадай ответ зала';
  }
  if (round.kind === 'final-wager') {
    return 'Финальная ставка';
  }
  if (round.kind === 'chorus-song') {
    return 'С места припева';
  }
  if (round.kind === 'voice-only') {
    return 'Только голос';
  }
  if (round.kind === 'song-pair') {
    return 'Две песни подряд';
  }
  if (round.kind === 'original-cover') {
    return 'Оригинал и кавер';
  }
  if (round.kind === 'song-moments') {
    return 'Одна песня, три момента';
  }
  if (round.kind === 'finish-chorus') {
    return 'Допой припев';
  }
  if (round.kind === 'guess-artist') {
    return 'Кто поёт?';
  }
  if (round.kind === 'guess-decade') {
    return 'Из какого десятилетия?';
  }
  if (round.kind === 'guess-film') {
    return 'Из какого фильма?';
  }
  if (round.kind === 'next-line') {
    return 'Следующая строка';
  }
  if (round.kind === 'reorder-lines') {
    return 'Перепутанные строки';
  }
  if (round.kind === 'song-timeline') {
    return 'Музыкальная хронология';
  }
  if (round.kind === 'odd-line') {
    return 'Лишняя строка';
  }
  if (round.kind === 'song-paraphrase') {
    return 'Песня своими словами';
  }
  if (round.kind === 'guess-song-line') {
    return 'Угадай по строке';
  }
  if (round.kind === 'three-clues') {
    return 'Три подсказки';
  }
  if (round.kind === 'pantomime') {
    return 'Песенная пантомима';
  }
  if (round.kind === 'hum-song') {
    return 'Напой без слов';
  }
  if (round.kind === 'karaoke-relay') {
    return 'Караоке-эстафета';
  }
  if (round.kind === 'sing-freeze') {
    return 'Пой и замри';
  }
  if (round.kind === 'sing-emotion') {
    return 'Спой с эмоцией';
  }
  if (round.kind === 'creative-line') {
    return 'Придумай свою строчку';
  }
  if (round.kind === 'picture-song') {
    return 'Картина вместо названия';
  }
  if (round.kind === 'word-search') {
    return 'Песенный филворд';
  }
  if (round.kind === 'artist-match') {
    return 'Найди пару';
  }
  if (round.kind === 'song-common') {
    return 'Что их объединяет?';
  }
  if (round.kind === 'voice-volume') {
    return 'Голосовой регулятор';
  }
  if (round.kind === 'word-substitution') {
    return 'Слово-подмена';
  }
  if (round.kind === 'sing-missing-word') {
    return 'Пропой пропущенное слово';
  }
  if (round.kind === 'backing-track') {
    return 'Угадай песню по минусовке';
  }
  return round.kind === 'emoji-song'
    ? 'Угадай песню по эмодзи'
    : 'Пропуск в разминке';
}

export function answerLabel(round: Extract<Round, { phase: 'revealed' }>) {
  if (round.kind === 'song-pair') {
    return round.answer.split('\n').join(' / ');
  }
  if (round.kind === 'song-moments') {
    return round.answer.split('\n').join(' → ');
  }
  return [round.answer, ...round.alternatives].join(' / ');
}
