import { Injectable, inject, signal } from '@angular/core';
import { idb, requestPersistentStorage } from './db';
import { Wine, WINE_TYPES, WineInput, WineType } from './models';
import { PhotoService } from './photo.service';

const BACKUP_FORMAT = 'wine-rating-backup';

interface Backup {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  wines: Wine[];
  /** Photo id -> JPEG as a data: URL. */
  photos: Record<string, string>;
}

/** All your wines, kept in memory and saved to the browser's IndexedDB. No server involved. */
@Injectable({ providedIn: 'root' })
export class WineService {
  private photos = inject(PhotoService);

  /** Every wine, most recently changed first. */
  readonly wines = signal<Wine[]>([]);
  readonly loadError = signal<string | null>(null);
  /** True once the stored wines have been read. */
  readonly loaded = signal(false);
  readonly ready: Promise<void>;

  constructor() {
    this.ready = idb
      .getAll<Wine>('wines')
      .then((list) => this.wines.set(sortRecent(list)))
      .catch((e) => this.loadError.set(e?.message ?? String(e)))
      .finally(() => this.loaded.set(true));
  }

  get(id: string): Wine | null {
    return this.wines().find((w) => w.id === id) ?? null;
  }

  findByBarcode(barcode: string): Wine[] {
    return this.wines().filter((w) => w.barcode === barcode);
  }

  /** Other entries of the same wine (same name and winery), e.g. other vintages. */
  siblings(wine: Wine): Wine[] {
    const key = sameWineKey(wine);
    return this.wines()
      .filter((w) => w.id !== wine.id && sameWineKey(w) === key)
      .sort((a, b) => (b.vintage ?? 0) - (a.vintage ?? 0));
  }

  async create(input: WineInput): Promise<Wine> {
    const now = new Date().toISOString();
    const wine: Wine = { ...input, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    await idb.put('wines', wine);
    this.wines.update((list) => [wine, ...list]);
    void requestPersistentStorage();
    return wine;
  }

  async update(id: string, input: WineInput): Promise<Wine> {
    const old = this.get(id);
    if (!old) throw new Error('That wine no longer exists.');
    const wine: Wine = { ...old, ...input, id, updatedAt: new Date().toISOString() };
    await idb.put('wines', wine);
    this.wines.update((list) => [wine, ...list.filter((w) => w.id !== id)]);
    return wine;
  }

  async delete(id: string): Promise<void> {
    const wine = this.get(id);
    await idb.delete('wines', id);
    this.wines.update((list) => list.filter((w) => w.id !== id));
    if (wine?.photoId) await this.photos.remove(wine.photoId).catch(() => undefined);
  }

  async deleteEverything(): Promise<void> {
    await idb.clear('wines');
    await idb.clear('photos');
    this.photos.forgetAll();
    this.wines.set([]);
  }

  // ---- backup ------------------------------------------------------------

  /** One JSON file with every wine and photo, to move to another device or keep safe. */
  async exportBackup(): Promise<Blob> {
    const wines = this.wines();
    const photos: Record<string, string> = {};
    for (const w of wines) {
      if (!w.photoId) continue;
      const blob = await this.photos.blob(w.photoId);
      if (blob) photos[w.photoId] = await blobToDataUrl(blob);
    }
    const backup: Backup = {
      format: BACKUP_FORMAT,
      version: 1,
      exportedAt: new Date().toISOString(),
      wines,
      photos,
    };
    return new Blob([JSON.stringify(backup)], { type: 'application/json' });
  }

  /** Adds the wines from a backup file. Wines that are already here are replaced by the backup's copy. */
  async importBackup(file: Blob): Promise<number> {
    let data: Partial<Backup>;
    try {
      data = JSON.parse(await file.text());
    } catch {
      throw new Error('That file isn’t a wine backup (it isn’t valid JSON).');
    }
    if (data?.format !== BACKUP_FORMAT || !Array.isArray(data.wines)) {
      throw new Error('That file isn’t a backup from this app.');
    }
    const wines = data.wines.map(cleanWine).filter((w): w is Wine => !!w);
    const photos = data.photos ?? {};
    for (const w of wines) {
      const dataUrl = w.photoId ? photos[w.photoId] : undefined;
      if (w.photoId && typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        await this.photos.save(await (await fetch(dataUrl)).blob(), w.photoId);
      } else if (w.photoId && !(await this.photos.blob(w.photoId))) {
        w.photoId = null;
      }
      await idb.put('wines', w);
    }
    const ids = new Set(wines.map((w) => w.id));
    this.wines.update((list) => sortRecent([...wines, ...list.filter((w) => !ids.has(w.id))]));
    void requestPersistentStorage();
    return wines.length;
  }
}

function sortRecent(list: Wine[]): Wine[] {
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function sameWineKey(w: Wine): string {
  return `${w.name.trim().toLowerCase()}|${(w.winery ?? '').trim().toLowerCase()}`;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/** Accepts a wine from a backup file only if it has the expected shape. */
function cleanWine(raw: unknown): Wine | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const id = str(w['id'], 64);
  const name = str(w['name'], 120);
  const score = num(w['score']);
  if (!id || !name || score == null) return null;
  const now = new Date().toISOString();
  const type = WINE_TYPES.some((t) => t.id === w['type']) ? (w['type'] as WineType) : null;
  const imageUrl = str(w['imageUrl'], 500);
  return {
    id,
    name,
    winery: str(w['winery'], 80),
    vintage: num(w['vintage']),
    type,
    grape: str(w['grape'], 80),
    region: str(w['region'], 80),
    price: num(w['price']),
    barcode: str(w['barcode'], 32),
    imageUrl: imageUrl?.startsWith('https://') ? imageUrl : null,
    score: Math.max(0, Math.min(10, Math.round(score))),
    notes: str(w['notes'], 2000),
    photoId: str(w['photoId'], 64),
    tastedOn: str(w['tastedOn'], 10) ?? now.slice(0, 10),
    createdAt: str(w['createdAt'], 40) ?? now,
    updatedAt: str(w['updatedAt'], 40) ?? now,
  };
}
