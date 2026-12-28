import type { GameQuestion } from './game-themes.ts';

export const classicEmoji = [
  {
    kind: 'emoji-song',
    line: '5️⃣ ⏱️',
    answer: 'Пять минут',
    alternatives: ['5 минут'],
  },
  { kind: 'emoji-song', line: '🌲 👶 🎄', answer: 'В лесу родилась ёлочка' },
  {
    kind: 'emoji-song',
    line: '3️⃣ ⚪ 🐎 ❄️',
    answer: 'Три белых коня',
    alternatives: ['3 белых коня'],
  },
] as const satisfies readonly GameQuestion[];

export const winterWords = [
  {
    kind: 'word-substitution',
    line: 'Котик и ветер',
    wrongWordIndex: 2,
    answer: 'снег',
  },
  {
    kind: 'word-substitution',
    line: 'Дед Мороз вальс',
    wrongWordIndex: 2,
    answer: 'блюз',
  },
  {
    kind: 'word-substitution',
    line: 'Подарок Деда',
    wrongWordIndex: 1,
    answer: 'Санты',
  },
] as const satisfies readonly GameQuestion[];

export const festiveEmoji = [
  {
    kind: 'emoji-song',
    line: '🎄 🧸 🪆',
    answer: 'Новогодние игрушки',
    hint: 'На ёлку развешивают то, что названо в песне.',
  },
  {
    kind: 'emoji-song',
    line: '🔔 🔔 🛷',
    answer: 'Jingle Bells',
    hint: 'Классическая англоязычная песня про колокольчики.',
    alternatives: ['Джингл беллс', 'Джингл белз'],
  },
  {
    kind: 'emoji-song',
    line: '🤏 🎄 🥶',
    answer: 'Маленькой ёлочке холодно зимой',
    hint: 'Детская песня про дерево, которому холодно в лесу.',
    alternatives: ['Маленькой ёлочке'],
  },
] as const satisfies readonly GameQuestion[];

export const midnightWords = [
  {
    kind: 'word-substitution',
    line: 'Новогодняя буря',
    wrongWordIndex: 1,
    answer: 'ночь',
  },
  {
    kind: 'word-substitution',
    line: 'Новогодний танец',
    wrongWordIndex: 1,
    answer: 'поцелуй',
  },
  {
    kind: 'word-substitution',
    line: 'Москва летняя',
    wrongWordIndex: 1,
    answer: 'новогодняя',
  },
] as const satisfies readonly GameQuestion[];

export const snowEmoji = [
  {
    kind: 'emoji-song',
    line: '🌨️ 👣 🌨️',
    answer: 'А снег идёт',
    hint: 'Зимняя песня, которую исполняла Майя Кристалинская.',
    alternatives: ['Снег идёт'],
  },
  {
    kind: 'emoji-song',
    line: '❄️ 🥶 🏠',
    answer: 'Зима-холода',
    hint: 'Песня Андрея Губина.',
    alternatives: ['Зима холода'],
  },
  {
    kind: 'emoji-song',
    line: '2️⃣ 🕺 ❄️ ❓',
    answer: 'Кабы не было зимы',
    hint: 'Песню исполняет мама Дяди Фёдора.',
    alternatives: ['Если бы не было зимы'],
  },
] as const satisfies readonly GameQuestion[];

export const frostyWords = [
  {
    kind: 'word-substitution',
    line: 'Летний сон',
    wrongWordIndex: 0,
    answer: 'Зимний',
  },
  {
    kind: 'word-substitution',
    line: 'Звенит январская капель',
    wrongWordIndex: 2,
    answer: 'вьюга',
  },
  {
    kind: 'word-substitution',
    line: 'Разговор со страхом',
    wrongWordIndex: 2,
    answer: 'счастьем',
  },
] as const satisfies readonly GameQuestion[];

export const finaleEmoji = [
  {
    kind: 'emoji-song',
    line: '✉️ 🎅',
    answer: 'Письмо Санте',
    hint: 'Песня Люси Чеботиной.',
  },
  {
    kind: 'emoji-song',
    line: '🔁 🎆 🎄',
    answer: 'Снова Новый год',
    hint: 'Трек GAYAZOV$ BROTHER$.',
  },
  {
    kind: 'emoji-song',
    line: '😴 🎄 🎶',
    answer: 'Новогодняя колыбельная',
    hint: 'Её записали polnalyubvi и Смешарики.',
    alternatives: ['Novogodniaia kolybelnaia'],
  },
] as const satisfies readonly GameQuestion[];
