import Link from 'next/link';
import s from '@/app/sports/Sports.module.css';

// A slim dark footer for the sports pages (the site footer is tall and
// light, and looks out of place under the dark sports theme).
export default function SportsFooter() {
  const year = new Date().getFullYear();
  return (
    <footer className={s.footer}>
      <div className={s.footerIn}>
        <nav className={s.footerLinks} aria-label="Khabar Darjeeling">
          <Link href="/">Khabar Darjeeling</Link>
          <Link href="/genre/sports">Sports news</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <nav className={s.footerSocial} aria-label="Follow us">
          <a href="https://whatsapp.com/channel/0029VbD933y3LdQQ0g9Z682b" target="_blank" rel="noopener noreferrer">WhatsApp</a>
          <a href="https://www.facebook.com/profile.php?id=61590708777947" target="_blank" rel="noopener noreferrer">Facebook</a>
          <a href="https://www.instagram.com/khabardarjeeling_2026" target="_blank" rel="noopener noreferrer">Instagram</a>
        </nav>
        <p className={s.footerNote}>© {year} Khabar Darjeeling · Darjeeling Web Studio</p>
      </div>
    </footer>
  );
}
