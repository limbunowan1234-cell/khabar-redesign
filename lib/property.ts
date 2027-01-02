import data from '@/data/property.json';

// Buildings advertised for sale in the hills. Every entry was read from the advert at `sourceUrl`
// on the date in `checked`. `phone` is only for a number a business publishes itself, or one the
// owner has agreed to have shown here: this file is public.
export const PROPERTY_TYPES = [
  { id: 'house', label: 'House' },
  { id: 'flat', label: 'Flat' },
  { id: 'hotel', label: 'Hotel or homestay' },
  { id: 'commercial', label: 'Commercial' },
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number]['id'];

export interface Property {
  id: string;
  title: string;
  area: string;
  type: PropertyType;
  priceInr?: number;
  details: string;
  seller?: string;
  phone?: string; // +91 and ten digits
  sourceName: string;
  sourceUrl: string;
  photoUrl?: string; // on the advertiser's own site, never copied here
  postedOn?: string; // YYYY-MM-DD, when the advert shows one
  checked?: string; // set when this advert was checked on a later date than the file-wide `checked`
}

const file = data as unknown as { checked: string; listings: Property[] };
export const PROPERTIES = file.listings;
export const PROPERTIES_CHECKED = file.checked;
