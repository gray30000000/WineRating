import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { PhotoService } from '../core/photo.service';
import { Icon } from './icon';

/** Shows your stored bottle photo (by photo id), falling back to a public image URL, then a bottle icon. */
@Component({
  selector: 'app-photo',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'photo' },
  template: `
    @if (src(); as s) {
      @if (zoomable()) {
        <a [href]="s" target="_blank" rel="noopener"><img [src]="s" [alt]="alt()" loading="lazy" (error)="onError(s)" /></a>
      } @else {
        <img [src]="s" [alt]="alt()" loading="lazy" (error)="onError(s)" />
      }
    } @else {
      <span class="photo-empty"><app-icon name="bottle" [size]="28" /></span>
    }
  `,
})
export class Photo {
  photoId = input<string | null | undefined>(null);
  fallbackUrl = input<string | null | undefined>(null);
  alt = input('');
  zoomable = input(false);

  private photos = inject(PhotoService);
  protected src = signal<string | null>(null);

  constructor() {
    effect(() => {
      const id = this.photoId();
      const fallback = this.fallbackUrl() ?? null;
      if (!id) {
        this.src.set(fallback);
        return;
      }
      this.src.set(null);
      this.photos
        .url(id)
        .then((url) => this.photoId() === id && this.src.set(url))
        .catch(() => this.photoId() === id && this.src.set(fallback));
    });
  }

  /** Image failed to load: try the fallback image, then the placeholder. */
  protected onError(failed: string): void {
    const fallback = this.fallbackUrl() ?? null;
    this.src.set(fallback && fallback !== failed ? fallback : null);
  }
}
