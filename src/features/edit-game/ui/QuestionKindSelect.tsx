import type { QuestionKind } from '../../../entities/game';
import { karaokeQuestionTitles } from '../../../../shared/game/karaoke-gaps';
import styles from './EditGameForm.module.css';

const formatGroups = [
  {
    label: 'Текст и подсказки',
    options: {
      'missing-word': 'Пропуск в разминке',
      'guess-song-line': 'Угадай по строке',
      'next-line': 'Следующая строка',
      'reorder-lines': 'Перепутанные строки',
      'odd-line': 'Лишняя строка',
      'song-paraphrase': 'Песня своими словами',
      'three-clues': 'Три подсказки',
    },
  },
  {
    label: 'Угадывание по записи',
    options: {
      'intro-song': 'Угадай по вступлению',
      'chorus-song': 'С места припева',
      'voice-only': 'Только голос',
      'backing-track': 'Угадай песню по минусовке',
      'song-pair': 'Две песни подряд',
      'original-cover': 'Оригинал и кавер',
      'song-moments': 'Одна песня, три момента',
      'guess-artist': 'Кто поёт?',
      'guess-decade': 'Из какого десятилетия?',
      'guess-film': 'Из какого фильма?',
    },
  },
  {
    label: 'Пение и выступления',
    options: {
      ...karaokeQuestionTitles,
      'finish-chorus': 'Допой припев',
      'hum-song': 'Напой без слов',
      pantomime: 'Песенная пантомима',
      'karaoke-relay': 'Караоке-эстафета',
      'sing-freeze': 'Пой и замри',
      'sing-emotion': 'Спой с эмоцией',
      'creative-line': 'Придумай свою строчку',
      'voice-volume': 'Голосовой регулятор',
    },
  },
  {
    label: 'Картинки и головоломки',
    options: {
      'emoji-song': 'Угадай песню по эмодзи',
      'picture-song': 'Картина вместо названия',
      'word-search': 'Песенный филворд',
      'artist-match': 'Найди пару',
      'song-common': 'Что их объединяет?',
      'song-timeline': 'Музыкальная хронология',
    },
  },
  {
    label: 'Бинго, голосование и ставки',
    options: {
      'music-bingo': 'Музыкальное бинго',
      'topic-blitz': 'Блиц по теме',
      'hall-answer': 'Угадай ответ зала',
      'seconds-auction': 'Аукцион секунд',
      'final-wager': 'Финальная ставка',
    },
  },
] satisfies { label: string; options: Partial<Record<QuestionKind, string>> }[];

const formatLabels = new Map(
  formatGroups.flatMap(({ options }) => Object.entries(options)),
);

export function questionKindLabel(kind?: QuestionKind) {
  if (kind === 'sing-missing-word') {
    return karaokeQuestionTitles['karaoke-gaps'];
  }
  if (kind === 'word-substitution') {
    return karaokeQuestionTitles['karaoke-substitution'];
  }
  return kind ? (formatLabels.get(kind) ?? kind) : 'Выберите формат';
}

interface QuestionKindSelectProps {
  id: string;
  value?: QuestionKind;
  onChange: (kind: QuestionKind) => void;
}

export function QuestionKindSelect({
  id,
  value,
  onChange,
}: QuestionKindSelectProps) {
  return (
    <label className={styles.field}>
      Тип задания
      <select
        id={id}
        required
        value={value ?? ''}
        onChange={(event) =>
          onChange(event.currentTarget.value as QuestionKind)
        }
      >
        <option value="" disabled>
          Выберите формат
        </option>
        {(value === 'sing-missing-word' || value === 'word-substitution') && (
          <option value={value} hidden>
            {questionKindLabel(value)}
          </option>
        )}
        {formatGroups.map(({ label, options }) => (
          <optgroup key={label} label={label}>
            {Object.entries(options).map(([kind, name]) => (
              <option key={kind} value={kind}>
                {name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
