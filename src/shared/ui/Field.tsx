import type { ComponentProps } from 'react';
import styles from './Controls.module.css';

export function Field({
  id,
  label,
  ...props
}: ComponentProps<'input'> & { id: string; label: string }) {
  return (
    <label htmlFor={id} className={styles.field}>
      {label}
      <input id={id} {...props} />
    </label>
  );
}
