export interface EarlyEntry {
  block: string;
  minimap: string;
  spots: unknown;
  sky: unknown;
  colours: unknown;
}
export interface EarlyList {
  format: string;
  maps: Record<string, EarlyEntry>;
}
export const EARLY_FORMAT: string;
export const EARLY_FOLDER: string;
export function earlyListPath(packageMd5: string, layout: number): string;
export function parseEarlyList(text: string): EarlyList | null;
export function entryIn(list: EarlyList | null, map: string): EarlyEntry | null;
