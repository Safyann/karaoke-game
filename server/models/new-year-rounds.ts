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
    line: 'На варежку с неба упала ромашка.',
    wrongWordIndex: 5,
    answer: 'снежинка',
  },
  {
    kind: 'word-substitution',
    line: 'У снеговика вместо носа выросла клубника.',
    wrongWordIndex: 5,
    answer: 'морковка',
    alternatives: ['морковь'],
  },
  {
    kind: 'word-substitution',
    line: 'С заснеженной горки дети скатились на самокате.',
    wrongWordIndex: 6,
    answer: 'санках',
    alternatives: ['ледянке', 'ватрушке'],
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
    line: 'В полночь на башне пробили трамваи.',
    wrongWordIndex: 5,
    answer: 'куранты',
    alternatives: ['часы'],
  },
  {
    kind: 'word-substitution',
    line: 'На верхушке ёлки мерцала кастрюля.',
    wrongWordIndex: 4,
    answer: 'звезда',
    alternatives: ['звёздочка'],
  },
  {
    kind: 'word-substitution',
    line: 'После полуночи над площадью рассыпался разноцветный компот.',
    wrongWordIndex: 6,
    answer: 'салют',
    alternatives: ['фейерверк'],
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
    line: 'На окнах мороз рисует буквы.',
    wrongWordIndex: 4,
    answer: 'узоры',
  },
  {
    kind: 'word-substitution',
    line: 'На новогодней ёлке зажглись фонари.',
    wrongWordIndex: 4,
    answer: 'огоньки',
    alternatives: ['лампочки'],
  },
  {
    kind: 'word-substitution',
    line: 'На катке мы зашнуровали тапочки.',
    wrongWordIndex: 4,
    answer: 'коньки',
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
