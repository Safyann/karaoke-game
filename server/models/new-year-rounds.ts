import type { GameQuestion } from './game-themes.ts';

// Тот же текст, что нужен валидатору; game-themes.ts переэкспортирует его,
// чтобы у блока-раунда и проверки не было циклического импорта значений.
export const reorderLinesPrompt = 'Расставьте строки куплета по порядку.';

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

export const newYearMissingWords = [
  {
    kind: 'missing-word',
    line: 'У леса на опушке жила ___ в избушке',
    answer: 'Зима',
  },
  {
    kind: 'missing-word',
    line: 'Ой, мороз, мороз, не морозь меня, не морозь меня, моего ___',
    answer: 'коня',
  },
  {
    kind: 'missing-word',
    line: 'Снегопад, снегопад, не мети мне на ___',
    answer: 'косы',
  },
] as const satisfies readonly GameQuestion[];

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
] as const satisfies readonly GameQuestion[];

export const winterSongLines = [
  {
    kind: 'guess-song-line',
    line: 'У леса на опушке жила Зима в избушке',
    hint: 'Она снежки солила в берёзовой кадушке.',
    answer: 'Зима (Потолок ледяной)',
    alternatives: ['Зима', 'Потолок ледяной'],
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
] as const satisfies readonly GameQuestion[];

export const holidayMissingWords = [
  {
    kind: 'missing-word',
    line: 'В лесу родилась ёлочка, в лесу она ___',
    answer: 'росла',
  },
  {
    kind: 'missing-word',
    line: 'И уносят меня, и уносят меня в звенящую снежную ___',
    answer: 'даль',
  },
  {
    kind: 'missing-word',
    line: 'Трутся спиной медведи о земную ___',
    answer: 'ось',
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
] as const satisfies readonly GameQuestion[];

export const holidayThreeClues = [
  {
    kind: 'three-clues',
    line: 'Её записали polnalyubvi и Смешарики.',
    hint: 'Колыбельная для тех, кто встречает Новый год.',
    finalHint: 'В названии — песня, под которую засыпают.',
    answer: 'Новогодняя колыбельная',
    alternatives: ['Novogodniaia kolybelnaia'],
  },
  {
    kind: 'three-clues',
    line: 'Современная песня исполнителя SHMELYOV.',
    hint: 'В названии — оранжевый цитрус с новогоднего стола.',
    finalHint: 'Её едят под бой курантов.',
    answer: 'Мандаринка',
  },
  {
    kind: 'three-clues',
    line: 'Рождественский хит Мэрайи Кэри.',
    hint: 'Героиня говорит, что не хочет подарков — ей нужен только один человек.',
    finalHint: 'Название начинается словами «All I want for Christmas…».',
    answer: 'All I Want for Christmas Is You',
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
