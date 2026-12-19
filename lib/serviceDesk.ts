import data from '@/data/service-desk.json';
import { REGIONS, type Region } from '@/lib/stays';

// Hand-checked public-service details. Every number, address and rule in data/service-desk.json
// was read from the official page in `sourceUrl` on the date in `checked`. Add an entry only after
// checking it the same way; never from memory, a forum or a booking site.

export { REGIONS };
export type { Region };

export const CATEGORIES = [
  { id: 'emergency', label: 'Emergency', ne: 'आपतकालीन' },
  { id: 'health', label: 'Hospitals', ne: 'अस्पताल' },
  { id: 'permits', label: 'Permits & travel', ne: 'अनुमतिपत्र' },
  { id: 'schemes', label: 'Schemes & documents', ne: 'योजना र कागजात' },
  { id: 'offices', label: 'Government offices', ne: 'सरकारी कार्यालय' },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];

export interface ServicePhone {
  number: string;
  label?: string;
}

export interface ServiceEntry {
  id: string;
  name: string;
  /** Short label for the emergency call buttons. */
  short?: string;
  nameNe?: string;
  category: Category;
  /** 'all' when the service covers every area on the site (a national helpline, a state scheme). */
  regions: Region[] | ['all'];
  summary: string;
  details?: string[];
  phones?: ServicePhone[];
  email?: string;
  address?: string;
  /** Only when the official page states them. */
  hours?: string;
  website?: string;
  mapQuery?: string;
  /** Shown as a big call button in the emergency strip. */
  pin?: boolean;
  sourceUrl: string;
  sourceLabel: string;
  checked: string; // YYYY-MM-DD
}

export const SERVICES = (data as unknown as { services: ServiceEntry[] }).services;
export const SERVICES_CHECKED = (data as unknown as { checked: string }).checked;

/** Entries older than this show a "due for a re-check" note. */
export const RECHECK_DAYS = 90;
