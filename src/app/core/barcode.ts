import { WineType } from './models';

/** Normalises a scanned or typed barcode so the same bottle always gets the same key. */
export function normalizeBarcode(raw: string): string {
  const code = raw.trim().replace(/\s+/g, '');
  // UPC-A (12 digits) is EAN-13 with a leading zero; scanners report either form.
  if (/^\d{12}$/.test(code)) return '0' + code;
  return code;
}

export interface ExternalWineInfo {
  name: string;
  winery: string;
  vintage: number | null;
  type: WineType | null;
  imageUrl: string | null;
}

/**
 * Looks the barcode up in Open Food Facts, a free open database that also lists many wines.
 * This is a public API called straight from the browser; nothing about you is sent.
 */
export async function lookupOpenFoodFacts(barcode: string): Promise<ExternalWineInfo | null> {
  if (!/^\d{8,14}$/.test(barcode)) return null;
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${barcode}.json?fields=product_name,brands,categories_tags,image_front_small_url,image_front_url`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    const json = await res.json();
    const p = json?.product;
    if (json?.status !== 1 || !p) return null;
    const name = String(p.product_name ?? '').trim();
    if (!name) return null;
    const year = name.match(/\b(19[5-9]\d|20[0-4]\d)\b/);
    return {
      name: name.slice(0, 120),
      winery: String(p.brands ?? '').split(',')[0].trim().slice(0, 80),
      vintage: year ? Number(year[1]) : null,
      type: guessType(Array.isArray(p.categories_tags) ? p.categories_tags : []),
      imageUrl: p.image_front_url || p.image_front_small_url || null,
    };
  } catch {
    return null;
  }
}

function guessType(tags: string[]): WineType | null {
  const t = tags.join(' ');
  if (/sparkling|champagne|cava|prosecco|cremant/.test(t)) return 'sparkling';
  if (/rose-wine|rosé|en:roses?-wines/.test(t)) return 'rose';
  if (/port-wine|sherr|madeira|fortified/.test(t)) return 'fortified';
  if (/dessert-wine|sweet-wine|sauternes|ice-wine/.test(t)) return 'dessert';
  if (/orange-wine/.test(t)) return 'orange';
  if (/red-wine/.test(t)) return 'red';
  if (/white-wine/.test(t)) return 'white';
  return null;
}
