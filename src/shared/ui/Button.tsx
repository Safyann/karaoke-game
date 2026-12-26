import type { ComponentProps } from 'react';
import styles from './Controls.module.css';

export function Button(props: ComponentProps<'button'>) {
  return <button type="button" className={styles.button} {...props} />;
}
