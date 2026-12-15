import { FlagIcon, NeedleIcon, PinIcon } from '@/components/Icons/Icons';
import { listLabel } from '@/lib/listStatus';
import styles from './StatusChip.module.css';

const ICONS = { played: FlagIcon, playing: NeedleIcon, want_to_play: PinIcon };

// Shows which list a game is on. Each list has its own color and its own icon, and the
// name is always written out, so the status never depends on color alone.
export default function StatusChip({ status, className = '' }) {
  const Icon = ICONS[status];
  if (!Icon) return null;
  return (
    <span className={`${styles.chip} ${styles[status]} ${className}`}>
      <Icon size={14} className={styles.icon} />
      {listLabel(status)}
    </span>
  );
}
