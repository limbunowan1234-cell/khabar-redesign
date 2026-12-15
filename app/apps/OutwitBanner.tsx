import Link from 'next/link';
import { bebas } from '@/lib/ashylumFont';
import styles from './outwitBanner.module.css';

// Promo banner for the free Outwit arcade (/play/outwit).
export default function OutwitBanner() {
  return (
    <Link href="/play/outwit" className={`${styles.banner} ${bebas.variable}`} aria-label="Outwit: play the free brain games">
      <span className={styles.glow} aria-hidden="true" />
      <div className={styles.text}>
        <span className={styles.kicker}>Free · Daily leaderboard</span>
        <span className={styles.logo} aria-hidden="true">
          <span className={styles.gold}>OUT</span><span className={styles.red}>WIT</span>
        </span>
        <span className={styles.tag}>Outthink. Outplay. Outlast.</span>
        <span className={styles.chips} aria-hidden="true">
          <span>🔐 Cipher Lock</span>
          <span>♞ Knight’s Tour</span>
          <span>🩸 Blood Auction</span>
          <span>🧱 Wall Siege</span>
          <span>🗡️ Traitor’s Table</span>
        </span>
      </div>
      <span className={styles.cta}>Play free →</span>
    </Link>
  );
}
