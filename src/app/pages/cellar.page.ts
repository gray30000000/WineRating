import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { WINE_TYPES, Wine, WineType, average, formatScore, vintageLabel } from '../core/models';
import { WineService } from '../core/wine.service';
import { BarcodeScanner } from '../shared/barcode-scanner';
import { Icon } from '../shared/icon';
import { Photo } from '../shared/photo';
import { Score } from '../shared/score';

type Sort = 'recent' | 'best' | 'worst' | 'name' | 'vintage';

@Component({
  selector: 'app-cellar',
  imports: [FormsModule, RouterLink, BarcodeScanner, Icon, Photo, Score],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head">
        <h1>My wines</h1>
        @if (wines.wines().length) {
          <span class="muted small">{{ wines.wines().length }} rated · avg {{ avg() }}</span>
        }
      </header>

      <div class="search-bar">
        <label class="search-input">
          <app-icon name="search" [size]="20" />
          <input type="search" placeholder="Wine, winery, grape, region, year…" [ngModel]="query()"
            (ngModelChange)="query.set($event)" aria-label="Search your wines" />
        </label>
        <button class="btn primary icon-label" type="button" (click)="scanning.set(true)">
          <app-icon name="scan" [size]="20" /> Scan
        </button>
      </div>

      @if (notFound(); as code) {
        <div class="card notice">
          <p>You haven’t rated the bottle with barcode <strong>{{ code }}</strong> yet.</p>
          <div class="row">
            <a class="btn primary" routerLink="/rate" [queryParams]="{ barcode: code }">Rate it now</a>
            <button class="btn ghost" type="button" (click)="notFound.set(null)">Dismiss</button>
          </div>
        </div>
      }

      @if (wines.wines().length) {
        <div class="chips" role="group" aria-label="Wine type">
          <button type="button" class="chip" [class.active]="!typeFilter()" (click)="typeFilter.set(null)">All</button>
          @for (t of typesPresent(); track t.id) {
            <button type="button" class="chip" [class.active]="typeFilter() === t.id" (click)="toggleType(t.id)">
              <span class="type-dot" [style.background]="t.color"></span>{{ t.label }}
            </button>
          }
        </div>
        <div class="chips" role="group" aria-label="Sort">
          @for (s of sorts; track s.id) {
            <button type="button" class="chip subtle" [class.active]="sort() === s.id" (click)="sort.set(s.id)">{{ s.label }}</button>
          }
        </div>
      }

      @if (!wines.loaded()) {
        <p class="muted center">Opening your journal…</p>
      } @else if (!wines.wines().length) {
        <div class="empty">
          <img class="brand-mark" src="icons/icon.svg" alt="" />
          <h2>Your wine journal is empty</h2>
          <p class="muted">Scan a bottle’s barcode or add a wine by name, then score it from 0 to 10.</p>
          <a class="btn primary" routerLink="/rate">Rate your first wine</a>
        </div>
      } @else if (!filtered().length) {
        <p class="muted center">No wines match.</p>
      } @else {
        <ul class="list">
          @for (w of filtered(); track w.id) {
            <li>
              <a class="list-item" [routerLink]="['/wine', w.id]">
                <app-photo class="thumb" [photoId]="w.photoId" [fallbackUrl]="w.imageUrl" [alt]="w.name" />
                <div class="grow">
                  <div class="title">{{ w.name }}</div>
                  <div class="muted small ellipsis">
                    {{ w.winery ? w.winery + ' · ' : '' }}{{ vintage(w) }}
                  </div>
                  @if (w.type || w.grape || w.region) {
                    <div class="small ellipsis meta-line">
                      @if (typeOf(w.type); as t) { <span class="type-dot" [style.background]="t.color" [title]="t.label"></span> }
                      {{ metaLine(w) }}
                    </div>
                  }
                </div>
                <app-score mode="badge" [value]="w.score" />
              </a>
            </li>
          }
        </ul>
      }
    </section>

    @if (scanning()) {
      <app-barcode-scanner title="Find a wine" (scanned)="onScanned($event)" (closed)="scanning.set(false)" />
    }
  `,
})
export class CellarPage {
  protected wines = inject(WineService);
  private router = inject(Router);

  protected query = signal('');
  protected sort = signal<Sort>('recent');
  protected typeFilter = signal<WineType | null>(null);
  protected scanning = signal(false);
  protected notFound = signal<string | null>(null);
  protected sorts: { id: Sort; label: string }[] = [
    { id: 'recent', label: 'Recent' },
    { id: 'best', label: 'Best' },
    { id: 'worst', label: 'Worst' },
    { id: 'name', label: 'A–Z' },
    { id: 'vintage', label: 'Vintage' },
  ];

  protected vintage = vintageLabel;
  protected typeOf = (id: WineType | null) => WINE_TYPES.find((t) => t.id === id) ?? null;
  protected avg = computed(() => formatScore(Math.round(average(this.wines.wines().map((w) => w.score)) * 10) / 10));
  protected typesPresent = computed(() => {
    const present = new Set(this.wines.wines().map((w) => w.type));
    return WINE_TYPES.filter((t) => present.has(t.id));
  });

  protected filtered = computed(() => {
    const terms = this.query().toLowerCase().split(/\s+/).filter(Boolean);
    const type = this.typeFilter();
    const list = this.wines.wines().filter((w) => {
      if (type && w.type !== type) return false;
      if (!terms.length) return true;
      const text = [w.name, w.winery, w.grape, w.region, w.vintage ?? 'nv', w.barcode, w.notes, this.typeOf(w.type)?.label]
        .join(' ')
        .toLowerCase();
      return terms.every((t) => text.includes(t));
    });
    const recent = (a: { updatedAt: string }, b: { updatedAt: string }) => b.updatedAt.localeCompare(a.updatedAt);
    switch (this.sort()) {
      case 'best':
        return [...list].sort((a, b) => b.score - a.score || recent(a, b));
      case 'worst':
        return [...list].sort((a, b) => a.score - b.score || recent(a, b));
      case 'name':
        return [...list].sort((a, b) => a.name.localeCompare(b.name) || (b.vintage ?? 0) - (a.vintage ?? 0));
      case 'vintage':
        return [...list].sort((a, b) => (a.vintage ?? 9999) - (b.vintage ?? 9999) || a.name.localeCompare(b.name));
      default:
        return list;
    }
  });

  protected metaLine(w: Wine): string {
    return [w.grape, w.region].filter(Boolean).join(' · ') || this.typeOf(w.type)?.label || '';
  }

  protected toggleType(id: WineType): void {
    this.typeFilter.update((cur) => (cur === id ? null : id));
  }

  protected onScanned(code: string): void {
    this.scanning.set(false);
    this.notFound.set(null);
    const matches = this.wines.findByBarcode(code);
    if (matches.length === 1) {
      void this.router.navigate(['/wine', matches[0].id]);
    } else if (matches.length > 1) {
      this.typeFilter.set(null);
      this.query.set(code);
    } else {
      this.notFound.set(code);
    }
  }
}
