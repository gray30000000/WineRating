export type WineType = 'red' | 'white' | 'rose' | 'sparkling' | 'orange' | 'dessert' | 'fortified';

export interface Wine {
  id: string;
  name: string;
  winery: string | null;
  /** Harvest year; null for non-vintage (NV) wines. */
  vintage: number | null;
  type: WineType | null;
  grape: string | null;
  region: string | null;
  price: number | null;
  barcode: string | null;
  /** Bottle picture from Open Food Facts, used when you haven't taken your own photo. */
  imageUrl: string | null;
  /** 0 (undrinkable) to 10 (outstanding). */
  score: number;
  notes: string | null;
  /** Key of your own photo in the browser's photo store. */
  photoId: string | null;
  /** Day you tasted it, yyyy-mm-dd. */
  tastedOn: string;
  createdAt: string;
  updatedAt: string;
}

export type WineInput = Omit<Wine, 'id' | 'createdAt' | 'updatedAt'>;

export const WINE_TYPES: { id: WineType; label: string; color: string }[] = [
  { id: 'red', label: 'Red', color: '#8c1c3a' },
  { id: 'white', label: 'White', color: '#e2cd78' },
  { id: 'rose', label: 'Rosé', color: '#ee9fb0' },
  { id: 'sparkling', label: 'Sparkling', color: '#f1e4a4' },
  { id: 'orange', label: 'Orange', color: '#df8a3c' },
  { id: 'dessert', label: 'Dessert', color: '#c98b2e' },
  { id: 'fortified', label: 'Fortified', color: '#5e1f24' },
];

export function wineType(id: WineType | null | undefined) {
  return WINE_TYPES.find((t) => t.id === id) ?? null;
}

export const SCORE_LABELS = [
  'Undrinkable',
  'Awful',
  'Poor',
  'Weak',
  'Below par',
  'Drinkable',
  'Decent',
  'Good',
  'Very good',
  'Excellent',
  'Outstanding',
];

export function scoreLabel(score: number | null | undefined): string {
  if (score == null) return '';
  return SCORE_LABELS[Math.max(0, Math.min(10, Math.round(score)))];
}

/** Shows whole scores as "7" and averages as "7.3". */
export function formatScore(score: number | null | undefined): string {
  if (score == null || Number.isNaN(score)) return '–';
  return Number.isInteger(score) ? String(score) : score.toFixed(1);
}

export function vintageLabel(w: Pick<Wine, 'vintage'>): string {
  return w.vintage ? String(w.vintage) : 'NV';
}

export function average(nums: number[]): number {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

export function errorMessage(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'object' && e && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}

/** Today's date as yyyy-mm-dd in local time. */
export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
