// Room chat clean-up for OUTWIT friend rooms: strip control characters, cap
// the length, and mask common abuse in English, Hindi and Nepali (Latin and
// Devanagari). Rooms are private links between friends, so this is a light
// guard, not moderation.

export const CHAT_MAX = 120;

const LATIN = [
  'fuck\\w*', 'f\\*+ck\\w*', 'motherf\\w*', 'shit\\w*', 'bitch\\w*', 'bastard\\w*', 'cunt\\w*', 'dicks?', 'asshole\\w*',
  'slut\\w*', 'whore\\w*', 'nigg\\w*', 'fag\\w*', 'retard\\w*',
  'chut', 'chutiy\\w*', 'chutia\\w*', 'chod\\w*', 'madarchod\\w*', 'maderchod\\w*', 'bhenchod\\w*', 'behenchod\\w*', 'bhanchod\\w*', 'bhosd\\w*',
  'randi\\w*', 'gandu\\w*', 'gaand\\w*', 'lund', 'laud[ae]\\w*', 'lavd[ae]\\w*', 'lodu\\w*', 'harami\\w*', 'kamina\\w*',
  'mc', 'bc', 'bsdk', 'mkc',
  'machikne\\w*', 'muji', 'mujis', 'puti', 'lado', 'geda',
];
const LATIN_RE = new RegExp(`\\b(?:${LATIN.join('|')})\\b`, 'gi');
const DEVANAGARI = ['चुतिया', 'चूतिया', 'मादरचोद', 'भेनचोद', 'बहनचोद', 'भोसडी', 'भोसड़ी', 'रंडी', 'गांडू', 'गाँडू', 'लौड़ा', 'हरामी', 'मुजी', 'मुजि', 'माचिक्ने', 'पुती'];

const mask = (w: string) => w[0] + '*'.repeat(Math.max(1, [...w].length - 1));

export function cleanChat(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let t = raw.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
  t = [...t].slice(0, CHAT_MAX).join('');
  t = t.replace(LATIN_RE, mask);
  for (const w of DEVANAGARI) t = t.split(w).join(mask(w));
  return t;
}
