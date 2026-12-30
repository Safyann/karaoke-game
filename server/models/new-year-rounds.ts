import { splitWordParts } from '../../shared/game/word-parts.ts';
import type { GameQuestion } from './game-themes.ts';
import { phraseBounds } from './question-phrase.ts';

// Тот же текст, что нужен валидатору; game-themes.ts переэкспортирует его,
// чтобы у блока-раунда и проверки не было циклического импорта значений.
export const reorderLinesPrompt = 'Расставьте строки куплета по порядку.';

// Если в одной фразе несколько заданий, делим её между соседними ответами.
function songRound(
  text: string,
  words: readonly string[],
  replacements: readonly string[],
) {
  let offset = 0;
  const parts = splitWordParts(text).map((part) => {
    const start = offset;
    offset += part.text.length;
    return { ...part, start };
  });
  const targets = words.map((word) => {
    const target = parts.findIndex((part) => part.text === word);
    if (target === -1) {
      throw new Error(`В тексте песни нет слова «${word}».`);
    }
    return target;
  });
  return targets.map((target, turn) => {
    const word = parts[target];
    const phrase = phraseBounds(text, word.start);
    const previous = targets[turn - 1];
    const next = targets[turn + 1];
    const start =
      previous !== undefined && parts[previous].start >= phrase.start
        ? parts[Math.ceil((previous + target) / 2)].start
        : phrase.start;
    const end =
      next !== undefined && parts[next].start < phrase.end
        ? parts[Math.ceil((target + next) / 2)].start
        : phrase.end;
    const before = text.slice(start, word.start);
    return {
      line: (
        before +
        replacements[turn] +
        text.slice(word.start + word.text.length, end)
      ).trim(),
      wrongWordIndex: splitWordParts(before).filter(
        ({ wordIndex }) => wordIndex !== undefined,
      ).length,
      answer: words[turn],
    };
  });
}

type SongCredits = Pick<GameQuestion, 'songTitle' | 'songArtist'>;

function gapRound(
  credits: SongCredits,
  text: string,
  words: readonly string[],
): GameQuestion[] {
  return songRound(
    text,
    words,
    words.map(() => '___'),
  ).map(({ line, answer }) => ({
    kind: 'missing-word',
    line,
    answer,
    ...credits,
  }));
}

function substitutionRound(
  credits: SongCredits,
  text: string,
  pairs: readonly (readonly [string, string])[],
): GameQuestion[] {
  return songRound(
    text,
    pairs.map(([word]) => word),
    pairs.map(([, wrong]) => wrong),
  ).map((question) => ({ kind: 'word-substitution', ...question, ...credits }));
}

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
  {
    kind: 'emoji-song',
    line: '✉️ 🎅',
    answer: 'Письмо Санте',
    hint: 'Песня Люси Чеботиной.',
  },
  {
    kind: 'emoji-song',
    line: '🍊 🎄',
    answer: 'Мандаринка',
    hint: 'Песня исполнителя SHMELYOV.',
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
  {
    kind: 'emoji-song',
    line: '❄️ 🔄 💨',
    answer: 'Снег кружится',
    hint: 'Песня ансамбля «Пламя».',
  },
  {
    kind: 'emoji-song',
    line: '😴 🎄 🎶',
    answer: 'Новогодняя колыбельная',
    hint: 'Её записали polnalyubvi и Смешарики.',
    alternatives: ['Novogodniaia kolybelnaia'],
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
  {
    kind: 'emoji-song',
    line: '🥶 🐎',
    answer: 'Ой, мороз, мороз',
    hint: 'Русская народная песня о зимнем холоде.',
    alternatives: ['Мороз, мороз'],
  },
  {
    kind: 'emoji-song',
    line: '🧊 🏠',
    answer: 'Зима (Потолок ледяной)',
    hint: 'Песня Эдуарда Хиля.',
    alternatives: ['Зима', 'Потолок ледяной'],
  },
] as const satisfies readonly GameQuestion[];

const littleTree =
  'Маленькой ёлочке холодно зимой, из лесу ёлочку взяли мы домой. Сколько на ёлочке шариков цветных, розовых пряников, шишек золотых! Бусы повесили, встали в хоровод, весело, весело встретим Новый год!';
const forestTree =
  'В лесу родилась ёлочка, в лесу она росла, зимой и летом стройная, зелёная была. Метель ей пела песенку: «Спи, ёлочка, бай-бай!» Мороз снежком укутывал: «Смотри, не замерзай!»';
const winterHut =
  'У леса на опушке жила Зима в избушке, она снежки солила в берёзовой кадушке, она сучила пряжу, она ткала холсты, ковала ледяные да над реками мосты. Потолок ледяной, дверь скрипучая, за шершавой стеной тьма колючая, как шагнёшь за порог — всюду иней, а из окон парок синий-синий.';
const threeHorses =
  'Остыли реки, и земля остыла, и чуть нахохлились дома. Это в городе тепло и сыро, а за городом зима, зима, зима. И уносят меня, и уносят меня в звенящую снежную даль три белых коня, эх, три белых коня: декабрь, январь и февраль!';
const bears =
  'Где-то на белом свете, там, где всегда мороз, трутся спиной медведи о земную ось. Мимо плывут столетья, спят подо льдом моря, трутся об ось медведи — вертится Земля.';
const ifNoWinter =
  'Кабы не было зимы в городах и сёлах, никогда б не знали мы этих дней весёлых. Не кружила б малышня возле снежной бабы, не петляла бы лыжня, кабы, кабы, кабы.';

export const newYearGaps = gapRound(
  { songTitle: 'Маленькой ёлочке холодно зимой' },
  littleTree,
  ['холодно', 'лесу', 'домой', 'шариков', 'хоровод'],
);

export const newYearSubstitutions = substitutionRound(
  { songTitle: 'В лесу родилась ёлочка', songArtist: 'Четыре голоса' },
  forestTree,
  [
    ['родилась', 'появилась'],
    ['росла', 'спала'],
    ['стройная', 'высокая'],
    ['Метель', 'Пурга'],
    ['замерзай', 'засыпай'],
  ],
);

export const winterGaps = gapRound(
  { songTitle: 'Зима (Потолок ледяной)', songArtist: 'Эдуард Хиль' },
  winterHut,
  ['опушке', 'избушке', 'кадушке', 'холсты', 'иней'],
);

export const winterSubstitutions = substitutionRound(
  { songTitle: 'Три белых коня' },
  threeHorses,
  [
    ['реки', 'лужи'],
    ['дома', 'леса'],
    ['тепло', 'светло'],
    ['звенящую', 'звонкую'],
    ['декабрь', 'ноябрь'],
  ],
);

export const holidayGaps = gapRound(
  { songTitle: 'Песенка о медведях', songArtist: 'Аида Ведищева' },
  bears,
  ['белом', 'мороз', 'столетья', 'моря', 'Земля'],
);

export const holidaySubstitutions = substitutionRound(
  { songTitle: 'Кабы не было зимы', songArtist: 'Валентина Толкунова' },
  ifNoWinter,
  [
    ['зимы', 'весны'],
    ['городах', 'посёлках'],
    ['весёлых', 'смешных'],
    ['малышня', 'детвора'],
    ['лыжня', 'дорога'],
  ],
);

export const newYearNextLines = [
  {
    kind: 'next-line',
    line: 'А снег идёт, а снег идёт,',
    answer: 'И всё вокруг чего-то ждёт.',
    choices: [
      'И всё вокруг чего-то ждёт.',
      'И вьюга за окном поёт.',
      'И тихо на душе у нас.',
    ],
  },
  {
    kind: 'next-line',
    line: 'Где-то на белом свете, там, где всегда мороз,',
    answer: 'Трутся спиной медведи о земную ось.',
    choices: [
      'Трутся спиной медведи о земную ось.',
      'Спят медведи в берлогах до весны.',
      'И снег ложится на дома.',
    ],
  },
  {
    kind: 'next-line',
    line: 'Кабы не было зимы в городах и сёлах,',
    answer: 'Никогда б не знали мы этих дней весёлых.',
    choices: [
      'Никогда б не знали мы этих дней весёлых.',
      'Никогда бы не гуляли мы по улицам пустым.',
      'Никогда б не пели мы песни про мороз.',
    ],
  },
  {
    kind: 'next-line',
    line: 'Jingle Bells, jingle bells,',
    answer: 'Jingle all the way.',
    choices: [
      'Jingle all the way.',
      'Jingle all the day.',
      'Jingle bells are ringing.',
    ],
  },
  {
    kind: 'next-line',
    line: 'Last Christmas, I gave you my heart,',
    answer: 'But the very next day you gave it away.',
    choices: [
      'But the very next day you gave it away.',
      'And the very next day you gave it away.',
      'But the very next week you gave it away.',
    ],
  },
] as const satisfies readonly GameQuestion[];

export const newYearParaphrases = [
  {
    kind: 'song-paraphrase',
    line: 'Песня Нины Бродской о том, как за окном звенит и кружит январская метель.',
    answer: 'Звенит январская вьюга',
    hint: 'В названии упомянуты звук, первый месяц года и метель.',
  },
  {
    kind: 'song-paraphrase',
    line: 'Герой признаётся, что в прошлое Рождество подарил сердце тому, кто уже на следующий день отдал его другому, и в этом году подарит его кому-то особенному.',
    answer: 'Last Christmas',
    hint: 'Хит группы Wham!.',
  },
  {
    kind: 'song-paraphrase',
    line: 'После шампанского и фейерверков группа поздравляет всех с Новым годом и желает, чтобы мечты обязательно сбылись.',
    answer: 'Happy New Year',
    hint: 'Песня группы ABBA.',
  },
  {
    kind: 'song-paraphrase',
    line: 'В весёлой песне поют о езде в санях по снегу, о звенящих бубенцах и о том, как весело петь всю дорогу.',
    answer: 'Jingle Bells',
    hint: 'Классическая англоязычная рождественская песня.',
    alternatives: ['Джингл беллс', 'Джингл белз'],
  },
  {
    kind: 'song-paraphrase',
    line: 'Праздничная песня о том, как все танцуют вокруг новогодней ёлки на рождественской вечеринке.',
    answer: "Rockin' Around the Christmas Tree",
    hint: 'В названии есть слово «качаться» и ёлка.',
  },
] as const satisfies readonly GameQuestion[];

export const newYearSongLines = [
  {
    kind: 'guess-song-line',
    line: 'Где-то на белом свете, там, где всегда мороз',
    hint: 'Трутся спиной медведи о земную ось.',
    answer: 'Песенка о медведях',
    alternatives: ['Где-то на белом свете'],
  },
  {
    kind: 'guess-song-line',
    line: 'Ой, мороз, мороз, не морозь меня',
    hint: 'Не морозь меня, моего коня.',
    answer: 'Ой, мороз, мороз',
    alternatives: ['Мороз, мороз'],
  },
  {
    kind: 'guess-song-line',
    line: 'Снегопад, снегопад, не мети мне на косы',
    hint: 'Не бросай мне в глаза серебро.',
    answer: 'Снегопад',
  },
  {
    kind: 'guess-song-line',
    line: 'У леса на опушке жила Зима в избушке',
    hint: 'Она снежки солила в берёзовой кадушке.',
    answer: 'Зима (Потолок ледяной)',
    alternatives: ['Зима', 'Потолок ледяной'],
  },
  {
    kind: 'guess-song-line',
    line: 'Кабы не было зимы в городах и сёлах',
    hint: 'Никогда б не знали мы этих дней весёлых.',
    answer: 'Кабы не было зимы',
    alternatives: ['Если бы не было зимы'],
  },
] as const satisfies readonly GameQuestion[];

export const winterThreeClues = [
  {
    kind: 'three-clues',
    line: 'Песня из фильма «Кавказская пленница».',
    hint: 'В ней медведи трутся спиной о земную ось.',
    finalHint: 'Начинается словами «Где-то на белом свете…».',
    answer: 'Песенка о медведях',
    alternatives: ['Где-то на белом свете'],
  },
  {
    kind: 'three-clues',
    line: 'Современная новогодняя песня Люси Чеботиной.',
    hint: 'В названии — послание зимнему волшебнику.',
    finalHint: 'Первое слово названия — «Письмо».',
    answer: 'Письмо Санте',
  },
  {
    kind: 'three-clues',
    line: 'Трек GAYAZOV$ BROTHER$.',
    hint: 'Песня о празднике, который возвращается опять.',
    finalHint: 'В названии есть слова «Новый год».',
    answer: 'Снова Новый год',
  },
  {
    kind: 'three-clues',
    line: 'Классическая рождественская песня на английском языке.',
    hint: 'В ней звенят колокольчики на санях.',
    finalHint: 'Первые слова: «Jingle bells, jingle bells…».',
    answer: 'Jingle Bells',
    alternatives: ['Джингл беллс', 'Джингл белз'],
  },
  {
    kind: 'three-clues',
    line: 'Русская народная песня о морозе.',
    hint: 'Герой просит не морозить его и коня.',
    finalHint: 'Первые слова: «Ой, мороз, мороз…».',
    answer: 'Ой, мороз, мороз',
    alternatives: ['Мороз, мороз'],
  },
] as const satisfies readonly GameQuestion[];

export const winterOddLines = [
  {
    kind: 'odd-line',
    line: 'Какая строка из другой песни?',
    answer: 'И уносят меня в звенящую снежную даль',
    choices: [
      'Потолок ледяной, дверь скрипучая',
      'За шершавой стеной тьма колючая',
      'Как шагнёшь за порог — всюду иней',
      'И уносят меня в звенящую снежную даль',
    ],
  },
  {
    kind: 'odd-line',
    line: 'Какая строка из другой песни?',
    answer: 'Не бросай мне в глаза серебро',
    choices: [
      'Ой, мороз, мороз',
      'Не морозь меня',
      'Моего коня',
      'Не бросай мне в глаза серебро',
    ],
  },
  {
    kind: 'odd-line',
    line: 'Какая строка из другой песни?',
    answer: 'Из лесу ёлочку взяли мы домой',
    choices: [
      'В лесу родилась ёлочка',
      'В лесу она росла',
      'Зимой и летом стройная',
      'Из лесу ёлочку взяли мы домой',
    ],
  },
  {
    kind: 'odd-line',
    line: 'Какая строка из другой песни?',
    answer: 'Потолок ледяной, дверь скрипучая',
    choices: [
      'Кабы не было зимы',
      'В городах и сёлах',
      'Никогда б не знали мы',
      'Потолок ледяной, дверь скрипучая',
    ],
  },
  {
    kind: 'odd-line',
    line: 'Какая строка из другой песни?',
    answer: 'Трутся спиной медведи о земную ось',
    choices: [
      'И уносят меня, и уносят меня',
      'В звенящую снежную даль',
      'Три белых коня, эх, три белых коня',
      'Трутся спиной медведи о земную ось',
    ],
  },
] as const satisfies readonly GameQuestion[];

export const winterVerseOrder = [
  {
    kind: 'reorder-lines',
    line: reorderLinesPrompt,
    answer:
      'Где-то на белом свете,\nТам, где всегда мороз,\nТрутся спиной медведи\nО земную ось.',
  },
  {
    kind: 'reorder-lines',
    line: reorderLinesPrompt,
    answer:
      'Jingle bells, jingle bells,\nJingle all the way,\nOh, what fun it is to ride\nIn a one-horse open sleigh.',
  },
  {
    kind: 'reorder-lines',
    line: reorderLinesPrompt,
    answer:
      "Last Christmas, I gave you my heart,\nBut the very next day you gave it away,\nThis year, to save me from tears,\nI'll give it to someone special.",
  },
  {
    kind: 'reorder-lines',
    line: reorderLinesPrompt,
    answer:
      'Маленькой ёлочке холодно зимой,\nИз лесу ёлочку взяли мы домой.\nСколько на ёлочке шариков цветных,\nРозовых пряников, шишек золотых!',
  },
  {
    kind: 'reorder-lines',
    line: reorderLinesPrompt,
    answer:
      'Метель ей пела песенку:\n«Спи, ёлочка, бай-бай!»\nМороз снежком укутывал:\n«Смотри, не замерзай!»',
  },
] as const satisfies readonly GameQuestion[];

export const holidaySongLines = [
  {
    kind: 'guess-song-line',
    line: "Rockin' around the Christmas tree",
    hint: 'At the Christmas party hop.',
    answer: "Rockin' Around the Christmas Tree",
  },
  {
    kind: 'guess-song-line',
    line: 'Sleigh bells ring, are you listening',
    hint: 'In the lane, snow is glistening.',
    answer: 'Winter Wonderland',
  },
  {
    kind: 'guess-song-line',
    line: 'Rudolph the red-nosed reindeer',
    hint: 'Had a very shiny nose.',
    answer: 'Rudolph the Red-Nosed Reindeer',
  },
  {
    kind: 'guess-song-line',
    line: 'Last Christmas, I gave you my heart',
    hint: 'But the very next day you gave it away.',
    answer: 'Last Christmas',
  },
  {
    kind: 'guess-song-line',
    line: "I don't want a lot for Christmas",
    hint: 'There is just one thing I need.',
    answer: 'All I Want for Christmas Is You',
  },
] as const satisfies readonly GameQuestion[];

export const holidayParaphrases = [
  {
    kind: 'song-paraphrase',
    line: 'За окном ужасная погода, но в камине так уютно горит огонь, что влюблённым не хочется уходить, пока не перестанет идти снег.',
    answer: 'Let It Snow',
    hint: 'Классическая американская песня, название которой просит: пусть снег идёт.',
    alternatives: ['Let It Snow! Let It Snow! Let It Snow!', 'Пусть идёт снег'],
  },
  {
    kind: 'song-paraphrase',
    line: 'Тихая ночь, всё спокойно и светло, у яслей мать с младенцем, и мир полон покоя.',
    answer: 'Silent Night',
    hint: 'Рождественский гимн, название которого переводится как «Тихая ночь».',
    alternatives: ['Тихая ночь'],
  },
  {
    kind: 'song-paraphrase',
    line: 'Песня ансамбля «Пламя» о том, как зимой за окном кружится и летает снег.',
    answer: 'Снег кружится',
    hint: 'Название начинается со слова «Снег».',
    alternatives: ['Снег кружится, летает, летает'],
  },
  {
    kind: 'song-paraphrase',
    line: 'Героиня не просит подарков к Рождеству — ей нужен только один человек.',
    answer: 'All I Want for Christmas Is You',
    hint: 'Рождественский хит Мэрайи Кэри.',
  },
  {
    kind: 'song-paraphrase',
    line: 'Герои снова и снова ждут праздника, который возвращается каждый год.',
    answer: 'Снова Новый год',
    hint: 'Трек GAYAZOV$ BROTHER$.',
  },
] as const satisfies readonly GameQuestion[];

export const holidayNextLines = [
  {
    kind: 'next-line',
    line: 'Ой, мороз, мороз, не морозь меня,',
    answer: 'Не морозь меня, моего коня.',
    choices: [
      'Не морозь меня, моего коня.',
      'Не тронь меня, моего коня.',
      'Не морозь меня, мою любовь.',
    ],
  },
  {
    kind: 'next-line',
    line: 'Снегопад, снегопад, не мети мне на косы,',
    answer: 'Не бросай мне в глаза серебро.',
    choices: [
      'Не бросай мне в глаза серебро.',
      'Не сыпь мне снег за воротник.',
      'Не заметай мне домой дорогу.',
    ],
  },
  {
    kind: 'next-line',
    line: 'У леса на опушке жила Зима в избушке,',
    answer: 'Она снежки солила в берёзовой кадушке.',
    choices: [
      'Она снежки солила в берёзовой кадушке.',
      'Она морозы слала из ледяной избушки.',
      'Она снега мела серебряной метлой.',
    ],
  },
  {
    kind: 'next-line',
    line: 'В лесу родилась ёлочка,',
    answer: 'В лесу она росла.',
    choices: ['В лесу она росла.', 'В лесу она цвела.', 'В саду она росла.'],
  },
  {
    kind: 'next-line',
    line: 'Маленькой ёлочке холодно зимой,',
    answer: 'Из лесу ёлочку взяли мы домой.',
    choices: [
      'Из лесу ёлочку взяли мы домой.',
      'Из лесу ёлочку увезли зимой.',
      'Из леса ёлочку взяли мы весной.',
    ],
  },
] as const satisfies readonly GameQuestion[];
