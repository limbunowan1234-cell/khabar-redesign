import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

// Inter (SIL Open Font License, assets/fonts/Inter-LICENSE.txt) for the
// sports share images. next/og only ships one regular-weight font, and the
// posters need heavy type.
let cache: Promise<{ name: string; data: Buffer; weight: 500 | 800 | 900; style: 'normal' }[]> | null = null;

// Literal paths so Vercel's file tracing ships the fonts with the function.
export function sportsFonts() {
  cache ??= Promise.all([
    readFile(join(process.cwd(), 'assets/fonts/inter-latin-500-normal.woff')),
    readFile(join(process.cwd(), 'assets/fonts/inter-latin-800-normal.woff')),
    readFile(join(process.cwd(), 'assets/fonts/inter-latin-900-normal.woff')),
  ]).then(([w5, w8, w9]) => [
    { name: 'Inter', data: w5, weight: 500 as const, style: 'normal' as const },
    { name: 'Inter', data: w8, weight: 800 as const, style: 'normal' as const },
    { name: 'Inter', data: w9, weight: 900 as const, style: 'normal' as const },
  ]);
  return cache;
}
