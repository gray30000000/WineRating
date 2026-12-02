import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { lookupOpenFoodFacts, normalizeBarcode } from '../core/barcode';
import { WINE_TYPES, Wine, WineInput, WineType, errorMessage, today } from '../core/models';
import { PhotoService } from '../core/photo.service';
import { ToastService } from '../core/toast.service';
import { WineService } from '../core/wine.service';
import { BarcodeScanner } from '../shared/barcode-scanner';
import { Icon } from '../shared/icon';
import { Photo } from '../shared/photo';
import { Score } from '../shared/score';

type Step = 'scan' | 'loading' | 'details';

@Component({
  selector: 'app-rate',
  imports: [FormsModule, BarcodeScanner, Icon, Photo, Score],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (step() === 'scan') {
      <app-barcode-scanner title="Scan the bottle" [allowSkip]="true"
        (scanned)="loadByBarcode($event)" (skipped)="startWithoutBarcode()" (closed)="closeScanner()" />
    }

    <section class="page">
      <header class="page-head">
        <button class="icon-btn" type="button" (click)="back()" aria-label="Back"><app-icon name="back" /></button>
        <h1>{{ existing() ? 'Update rating' : 'Rate a wine' }}</h1>
      </header>

      @if (step() === 'loading') {
        <p class="muted center">Looking up the bottle…</p>
      }

      @if (step() === 'details') {
        <form class="stack" (ngSubmit)="save()">
          <div class="card stack">
            <div class="row">
              <app-photo class="thumb lg" [fallbackUrl]="externalImage()" [alt]="name" />
              <div class="grow stack tight">
                <div class="muted small">{{ barcode() ? 'Barcode ' + barcode() : 'No barcode' }}</div>
                @if (note()) { <div class="small">{{ note() }}</div> }
                <div class="row wrap tight">
                  <button class="link small" type="button" (click)="step.set('scan')">Scan a different bottle</button>
                  @if (existing()) {
                    <button class="link small" type="button" (click)="rateAnotherVintage()">Rate another vintage instead</button>
                  }
                </div>
              </div>
            </div>
            <label class="field">
              <span>Wine</span>
              <input class="input" name="name" [(ngModel)]="name" required maxlength="120"
                placeholder="e.g. Reserva Tinto" autocomplete="off" />
            </label>
            <div class="two-col tight">
              <label class="field">
                <span>Winery <span class="muted">(optional)</span></span>
                <input class="input" name="winery" [(ngModel)]="winery" maxlength="80" placeholder="e.g. Bodegas Muga" />
              </label>
              <label class="field">
                <span>Vintage <span class="muted">(blank = NV)</span></span>
                <input class="input" name="vintage" [(ngModel)]="vintage" inputmode="numeric" maxlength="4"
                  placeholder="e.g. 2019" autocomplete="off" />
              </label>
            </div>
            <div class="field">
              <span>Type</span>
              <div class="type-picker" role="radiogroup" aria-label="Wine type">
                @for (t of types; track t.id) {
                  <button type="button" role="radio" class="chip" [class.active]="type() === t.id"
                    [attr.aria-checked]="type() === t.id" (click)="toggleType(t.id)">
                    <span class="type-dot" [style.background]="t.color"></span>{{ t.label }}
                  </button>
                }
              </div>
            </div>
            <div class="two-col tight">
              <label class="field">
                <span>Grape <span class="muted">(optional)</span></span>
                <input class="input" name="grape" [(ngModel)]="grape" maxlength="80" placeholder="e.g. Tempranillo" />
              </label>
              <label class="field">
                <span>Region <span class="muted">(optional)</span></span>
                <input class="input" name="region" [(ngModel)]="region" maxlength="80" placeholder="e.g. Rioja, Spain" />
              </label>
              <label class="field">
                <span>Price <span class="muted">(optional)</span></span>
                <input class="input" name="price" [(ngModel)]="price" inputmode="decimal" maxlength="10" placeholder="e.g. 14.99" />
              </label>
              <label class="field">
                <span>Tasted on</span>
                <input class="input" type="date" name="tastedOn" [(ngModel)]="tastedOn" required [max]="maxDate" />
              </label>
            </div>
          </div>

          <div class="card stack">
            <span class="label">Your score</span>
            <app-score mode="pick" [(value)]="score" />
            <label class="field">
              <span>Tasting notes <span class="muted">(optional)</span></span>
              <textarea class="input" name="notes" rows="4" maxlength="2000" [(ngModel)]="notes"
                placeholder="Nose, palate, finish… What would you pair it with?"></textarea>
            </label>
          </div>

          <div class="card stack">
            <span class="label">Bottle photo</span>
            @if (photoPreview(); as src) {
              <img class="photo-preview" [src]="src" alt="New photo" />
            } @else if (keptPhotoId()) {
              <app-photo class="photo-preview" [photoId]="keptPhotoId()" alt="Your photo" />
            }
            <div class="row wrap">
              <label class="btn icon-label">
                <app-icon name="camera" [size]="20" /> {{ hasPhoto() ? 'Retake' : 'Take photo' }}
                <input type="file" accept="image/*" capture="environment" hidden (change)="onFile($event)" />
              </label>
              <label class="btn ghost icon-label">
                <app-icon name="image" [size]="20" /> Choose
                <input type="file" accept="image/*" hidden (change)="onFile($event)" />
              </label>
              @if (hasPhoto()) {
                <button class="btn ghost danger" type="button" (click)="clearPhoto()">Remove</button>
              }
            </div>
          </div>

          @if (error()) { <p class="alert error">{{ error() }}</p> }

          <button class="btn primary block lg" type="submit" [disabled]="saving() || !canSave()">
            {{ saving() ? 'Saving…' : score() == null ? 'Pick a score to save' : existing() ? 'Save changes' : 'Save rating' }}
          </button>
        </form>
      }
    </section>
  `,
})
export class RatePage implements OnDestroy {
  /** Query params (bound by the router). */
  barcodeParam = input<string | undefined>(undefined, { alias: 'barcode' });
  /** Edit this wine. */
  id = input<string | undefined>();
  /** Rate another vintage of this wine (copies its details). */
  from = input<string | undefined>();

  private wines = inject(WineService);
  private photos = inject(PhotoService);
  private router = inject(Router);
  private toast = inject(ToastService);

  protected types = WINE_TYPES;
  protected maxDate = today();
  protected step = signal<Step>('loading');
  protected barcode = signal<string | null>(null);
  protected existing = signal<Wine | null>(null);
  protected externalImage = signal<string | null>(null);
  protected note = signal<string | null>(null);
  protected name = '';
  protected winery = '';
  protected vintage = '';
  protected grape = '';
  protected region = '';
  protected price = '';
  protected tastedOn = today();
  protected notes = '';
  protected type = signal<WineType | null>(null);
  protected score = signal<number | null>(null);
  protected photoBlob = signal<Blob | null>(null);
  protected photoPreview = signal<string | null>(null);
  protected keptPhotoId = signal<string | null>(null);
  protected saving = signal(false);
  protected error = signal<string | null>(null);

  protected hasPhoto = computed(() => !!this.photoPreview() || !!this.keptPhotoId());
  protected canSave = computed(() => this.score() != null);

  constructor() {
    effect(() => {
      const id = this.id();
      const from = this.from();
      const barcode = this.barcodeParam();
      untracked(() => {
        if (id) void this.loadById(id, false);
        else if (from) void this.loadById(from, true);
        else if (barcode) void this.loadByBarcode(barcode);
        else this.step.set('scan');
      });
    });
  }

  ngOnDestroy(): void {
    this.revokePreview();
  }

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigate(['/']);
  }

  protected closeScanner(): void {
    // Opened from "Scan a different bottle": go back to the form, otherwise leave the page.
    if (this.existing() || this.barcode() || this.note()) this.step.set('details');
    else this.back();
  }

  protected toggleType(t: WineType): void {
    this.type.update((cur) => (cur === t ? null : t));
  }

  protected async loadByBarcode(raw: string): Promise<void> {
    const code = normalizeBarcode(raw);
    this.reset();
    this.barcode.set(code);
    this.step.set('loading');
    try {
      await this.wines.ready;
      const mine = this.wines.findByBarcode(code)[0];
      if (mine) {
        this.useWine(mine);
        this.note.set('You rated this bottle before. Update it below, or rate another vintage.');
      } else {
        const info = await lookupOpenFoodFacts(code);
        if (info) {
          this.name = info.name;
          this.winery = info.winery;
          this.vintage = info.vintage ? String(info.vintage) : '';
          this.type.set(info.type);
          this.externalImage.set(info.imageUrl);
          this.note.set('Filled in from Open Food Facts. Check the details before saving.');
        } else {
          this.note.set('New bottle. Add its name below.');
        }
      }
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    this.step.set('details');
  }

  protected startWithoutBarcode(): void {
    this.reset();
    this.note.set('New wine. Add its name below.');
    this.step.set('details');
  }

  private async loadById(id: string, asNewVintage: boolean): Promise<void> {
    this.reset();
    this.step.set('loading');
    await this.wines.ready;
    const wine = this.wines.get(id);
    if (!wine) {
      this.error.set('That wine no longer exists.');
      this.note.set('New wine. Add its name below.');
    } else {
      this.barcode.set(wine.barcode);
      this.useWine(wine);
      if (asNewVintage) this.rateAnotherVintage();
    }
    this.step.set('details');
  }

  private useWine(w: Wine): void {
    this.existing.set(w);
    this.name = w.name;
    this.winery = w.winery ?? '';
    this.vintage = w.vintage ? String(w.vintage) : '';
    this.grape = w.grape ?? '';
    this.region = w.region ?? '';
    this.price = w.price != null ? String(w.price) : '';
    this.tastedOn = w.tastedOn;
    this.notes = w.notes ?? '';
    this.type.set(w.type);
    this.score.set(w.score);
    this.externalImage.set(w.imageUrl);
    this.keptPhotoId.set(w.photoId);
  }

  /** Keeps the wine's details but starts a fresh rating, for a different vintage of the same wine. */
  protected rateAnotherVintage(): void {
    this.existing.set(null);
    this.vintage = '';
    this.price = '';
    this.notes = '';
    this.tastedOn = today();
    this.score.set(null);
    this.keptPhotoId.set(null);
    this.note.set('Same wine, new rating. Enter the vintage you’re tasting.');
  }

  protected async onFile(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    try {
      const blob = await this.photos.compress(file);
      this.revokePreview();
      this.photoBlob.set(blob);
      this.photoPreview.set(URL.createObjectURL(blob));
      this.keptPhotoId.set(null);
    } catch (e) {
      this.toast.error(errorMessage(e));
    }
  }

  protected clearPhoto(): void {
    this.revokePreview();
    this.photoBlob.set(null);
    this.photoPreview.set(null);
    this.keptPhotoId.set(null);
  }

  protected async save(): Promise<void> {
    const score = this.score();
    if (score == null) return;
    const name = this.name.trim();
    if (!name) return this.error.set('Give the wine a name.');

    const vintageText = String(this.vintage ?? '').trim();
    const maxYear = new Date().getFullYear() + 1;
    let vintage: number | null = null;
    if (vintageText && !/^nv$/i.test(vintageText)) {
      vintage = Number(vintageText);
      if (!/^\d{4}$/.test(vintageText) || vintage < 1800 || vintage > maxYear) {
        return this.error.set(`Vintage should be a year like 2019 (up to ${maxYear}), or blank for non-vintage.`);
      }
    }
    const priceText = String(this.price ?? '').trim().replace(',', '.');
    const price = priceText ? Number(priceText.replace(/[^\d.]/g, '')) : null;
    if (price != null && (!Number.isFinite(price) || price < 0)) return this.error.set('Price should be a number.');

    this.saving.set(true);
    this.error.set(null);
    let newPhotoId: string | null = null;
    try {
      const blob = this.photoBlob();
      if (blob) newPhotoId = await this.photos.save(blob);
      const photoId = newPhotoId ?? this.keptPhotoId();

      const input: WineInput = {
        name,
        winery: this.winery.trim() || null,
        vintage,
        type: this.type(),
        grape: this.grape.trim() || null,
        region: this.region.trim() || null,
        price,
        barcode: this.barcode(),
        imageUrl: this.externalImage(),
        score,
        notes: this.notes.trim() || null,
        photoId,
        tastedOn: this.tastedOn || today(),
      };
      const old = this.existing();
      const saved = old ? await this.wines.update(old.id, input) : await this.wines.create(input);

      if (old?.photoId && old.photoId !== photoId) void this.photos.remove(old.photoId).catch(() => undefined);

      this.toast.show(old ? 'Rating updated' : 'Rating saved');
      void this.router.navigate(['/wine', saved.id], { replaceUrl: true });
    } catch (e) {
      if (newPhotoId) void this.photos.remove(newPhotoId).catch(() => undefined);
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  private reset(): void {
    this.clearPhoto();
    this.barcode.set(null);
    this.existing.set(null);
    this.externalImage.set(null);
    this.note.set(null);
    this.error.set(null);
    this.type.set(null);
    this.score.set(null);
    this.name = '';
    this.winery = '';
    this.vintage = '';
    this.grape = '';
    this.region = '';
    this.price = '';
    this.notes = '';
    this.tastedOn = today();
  }

  private revokePreview(): void {
    const url = this.photoPreview();
    if (url) URL.revokeObjectURL(url);
  }
}
