import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { errorMessage, vintageLabel, wineType } from '../core/models';
import { ToastService } from '../core/toast.service';
import { WineService } from '../core/wine.service';
import { Icon } from '../shared/icon';
import { Photo } from '../shared/photo';
import { Score } from '../shared/score';

@Component({
  selector: 'app-wine',
  imports: [RouterLink, DatePipe, DecimalPipe, Icon, Photo, Score],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head">
        <button class="icon-btn" type="button" (click)="back()" aria-label="Back"><app-icon name="back" /></button>
        <h1 class="grow ellipsis">{{ wine()?.name ?? 'Wine' }}</h1>
      </header>

      @if (wine(); as w) {
        <div class="card wine-hero">
          <app-photo class="hero-photo" [photoId]="w.photoId" [fallbackUrl]="w.imageUrl" [alt]="w.name" [zoomable]="true" />
          <div class="stack tight grow">
            @if (type(); as t) {
              <span class="type-tag"><span class="type-dot" [style.background]="t.color"></span>{{ t.label }}</span>
            }
            <h2 class="wine-name">{{ w.name }}</h2>
            <div class="muted">{{ w.winery ? w.winery + ' · ' : '' }}{{ vintage() }}</div>
          </div>
        </div>

        <div class="card stack">
          <app-score mode="bar" [value]="w.score" />
          <div class="muted small">Tasted {{ w.tastedOn | date: 'mediumDate' }}</div>
          @if (w.notes) { <p class="comment tasting-notes">{{ w.notes }}</p> }
        </div>

        <dl class="card facts">
          @if (w.grape) { <div><dt>Grape</dt><dd>{{ w.grape }}</dd></div> }
          @if (w.region) { <div><dt>Region</dt><dd>{{ w.region }}</dd></div> }
          <div><dt>Vintage</dt><dd>{{ vintage() }}</dd></div>
          @if (w.price != null) { <div><dt>Price</dt><dd>{{ w.price | number: '1.0-2' }}</dd></div> }
          @if (w.barcode) { <div><dt>Barcode</dt><dd>{{ w.barcode }}</dd></div> }
          <div><dt>Rated</dt><dd>{{ w.createdAt | date: 'mediumDate' }}</dd></div>
        </dl>

        <div class="row wrap">
          <a class="btn primary icon-label" routerLink="/rate" [queryParams]="{ id: w.id }">
            <app-icon name="edit" [size]="18" /> Edit
          </a>
          <a class="btn icon-label" routerLink="/rate" [queryParams]="{ from: w.id }">
            <app-icon name="copy" [size]="18" /> Rate another vintage
          </a>
          <button class="btn ghost danger icon-label" type="button" (click)="remove()">
            <app-icon name="trash" [size]="18" /> Delete
          </button>
        </div>

        @if (siblings().length) {
          <h2 class="section-title">Other vintages you rated</h2>
          <ul class="list">
            @for (s of siblings(); track s.id) {
              <li>
                <a class="list-item" [routerLink]="['/wine', s.id]">
                  <div class="grow">
                    <div class="title">{{ label(s) }}</div>
                    <div class="muted small">Tasted {{ s.tastedOn | date: 'mediumDate' }}</div>
                  </div>
                  <app-score mode="badge" [value]="s.score" />
                </a>
              </li>
            }
          </ul>
        }
      } @else if (loaded()) {
        <div class="empty">
          <h2>Wine not found</h2>
          <p class="muted">It may have been deleted.</p>
          <a class="btn primary" routerLink="/">Back to my wines</a>
        </div>
      }
    </section>
  `,
})
export class WinePage {
  id = input.required<string>();

  private wines = inject(WineService);
  private router = inject(Router);
  private toast = inject(ToastService);

  protected loaded = this.wines.loaded;
  protected wine = computed(() => this.wines.wines().find((w) => w.id === this.id()) ?? null);
  protected type = computed(() => wineType(this.wine()?.type));
  protected vintage = computed(() => (this.wine() ? vintageLabel(this.wine()!) : ''));
  protected siblings = computed(() => {
    const w = this.wine();
    return w ? this.wines.siblings(w) : [];
  });
  protected label = vintageLabel;

  protected async remove(): Promise<void> {
    const w = this.wine();
    if (!w || !confirm(`Delete your rating of ${w.name}? This can’t be undone.`)) return;
    try {
      await this.wines.delete(w.id);
      this.toast.show('Rating deleted');
      void this.router.navigate(['/'], { replaceUrl: true });
    } catch (e) {
      this.toast.error(errorMessage(e));
    }
  }

  protected back(): void {
    if (history.length > 1) history.back();
    else void this.router.navigate(['/']);
  }
}
