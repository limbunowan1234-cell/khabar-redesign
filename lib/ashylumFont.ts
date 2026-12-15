import { Bebas_Neue } from 'next/font/google';

// Display face for the Outwit banner (/apps) and the practice arcade (/play/outwit).
// Defined once here so both places share a single font instance.
export const bebas = Bebas_Neue({ weight: '400', subsets: ['latin'], variable: '--font-ashylum', display: 'swap' });
