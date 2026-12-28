import type { GameTheme } from '../../../entities/room';
import styles from './HostPage.module.css';

export function ThemePicker({
  themes,
  value,
  disabled,
  onSelect,
}: {
  themes: GameTheme[];
  value: string;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const categories = new Map<string, GameTheme[]>();
  for (const theme of themes) {
    categories.set(theme.category, [
      ...(categories.get(theme.category) ?? []),
      theme,
    ]);
  }
  return (
    <label className={styles.network}>
      Тематическая игра
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => onSelect(event.currentTarget.value)}
      >
        {[...categories].map(([category, games]) => (
          <optgroup key={category} label={category}>
            {games.map((game) => (
              <option key={game.id} value={game.id}>
                {game.title}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
