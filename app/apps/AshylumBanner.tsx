import Link from 'next/link';
import { bebas } from '@/lib/ashylumFont';
import styles from './ashylumBanner.module.css';

// Promo banner for the free Ashylum practice arcade (/play/ashylum).
export default function AshylumBanner() {
  return (
    <Link href="/play/ashylum" className={`${styles.banner} ${bebas.variable}`} aria-label="Ashylum: play the free practice games">
      <span className={styles.glow} aria-hidden="true" />
      <div className={styles.text}>
        <span className={styles.kicker}>Free · Play with friends</span>
        <span className={styles.logo} aria-hidden="true">
          <span className={styles.gold}>ASHY</span><span className={styles.red}>LUM</span>
        </span>
        <span className={styles.tag}>A game of survival, logic &amp; betrayal</span>
        <span className={styles.chips} aria-hidden="true">
          <span>🔐 Cipher Lock</span>
          <span>🩸 Blood Auction</span>
          <span>🗡️ Traitor’s Table</span>
        </span>
      </div>
      <span className={styles.cta}>Play free →</span>
    </Link>
  );
}
