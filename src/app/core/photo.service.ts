import { Injectable } from '@angular/core';
import { idb } from './db';

const MAX_SIDE = 1280;

/** Your bottle photos, stored as JPEG blobs in the browser (IndexedDB). */
@Injectable({ providedIn: 'root' })
export class PhotoService {
  private urls = new Map<string, Promise<string>>();

  /** Shrinks a camera photo to a JPEG of at most 1280px on its long side. */
  async compress(file: Blob): Promise<Blob> {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not read the photo'))),
        'image/jpeg',
        0.82,
      ),
    );
  }

  async save(blob: Blob, id: string = crypto.randomUUID()): Promise<string> {
    await idb.put('photos', blob, id);
    this.forget(id);
    return id;
  }

  async remove(id: string): Promise<void> {
    this.forget(id);
    await idb.delete('photos', id);
  }

  blob(id: string): Promise<Blob | undefined> {
    return idb.get<Blob>('photos', id);
  }

  /** Object URL for a stored photo (cached for the life of the page). */
  url(id: string): Promise<string> {
    let url = this.urls.get(id);
    if (!url) {
      url = this.blob(id).then((b) => {
        if (!b) {
          this.urls.delete(id);
          throw new Error('Photo not found');
        }
        return URL.createObjectURL(b);
      });
      this.urls.set(id, url);
    }
    return url;
  }

  /** Drops every cached object URL (after deleting or importing everything). */
  forgetAll(): void {
    for (const id of [...this.urls.keys()]) this.forget(id);
  }

  private forget(id: string): void {
    const url = this.urls.get(id);
    this.urls.delete(id);
    void url?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
  }
}
