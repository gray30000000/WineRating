import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WINE_TYPES, Wine, average, formatScore, vintageLabel } from '../core/models';
import { WineService } from '../core/wine.service';
import { Photo } from '../shared/photo';
import { Score } from '../shared/score';

interface Group {
  name: string;
  count: number;
  avg: number;
  color?: string;
}

@Component({
  selector: 'app-insights',
  imports: [RouterLink, Photo, Score],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head"><h1>Insights</h1></header>

      @if (!wines.loaded()) {
        <p class="muted center">Opening your journal…</p>
      } @else if (!all().length) {
        <div class="empty">
          <h2>Nothing to show yet</h2>
          <p class="muted">Rate a few wines and your favourite grapes, regions and styles will show up here.</p>
          <a class="btn primary" routerLink="/rate">Rate a wine</a>
        </div>
      } @else {
        <div class="stat-tiles">
          <div class="card stat-tile"><div class="big-number">{{ all().length }}</div><div class="muted small">wines rated</div></div>
          <div class="card stat-tile"><div class="big-number">{{ fmt(avg()) }}</div><div class="muted small">average score</div></div>
          <div class="card stat-tile"><div class="big-number">{{ greats() }}</div><div class="muted small">scored 9 or 10</div></div>
        </div>

        <h2 class="section-title">How you score</h2>
        <div class="card">
          <div class="histogram" role="img" [attr.aria-label]="histogramLabel()">
            @for (b of histogram(); track b.score) {
              <div class="hist-col" [title]="b.count + (b.count === 1 ? ' wine' : ' wines') + ' scored ' + b.score">
                <span class="hist-plot">
                  <span class="hist-count">{{ b.count || '' }}</span>
                  <span class="hist-bar" [style.height.%]="b.height"></span>
                </span>
                <span class="hist-label">{{ b.score }}</span>
              </div>
            }
          </div>
        </div>

        <h2 class="section-title">By style</h2>
        <ul class="card breakdown">
          @for (g of byType(); track g.name) {
            <li>
              <span class="type-dot" [style.background]="g.color"></span>
              <span class="grow">{{ g.name }} <span class="muted small">· {{ g.count }}</span></span>
              <app-score mode="bar" [value]="round(g.avg)" />
            </li>
          }
        </ul>

        @if (byGrape().length) {
          <h2 class="section-title">Favourite grapes</h2>
          <ul class="card breakdown">
            @for (g of byGrape(); track g.name) {
              <li>
                <span class="grow">{{ g.name }} <span class="muted small">· {{ g.count }}</span></span>
                <app-score mode="bar" [value]="round(g.avg)" />
              </li>
            }
          </ul>
        }

        @if (byRegion().length) {
          <h2 class="section-title">Favourite regions</h2>
          <ul class="card breakdown">
            @for (g of byRegion(); track g.name) {
              <li>
                <span class="grow">{{ g.name }} <span class="muted small">· {{ g.count }}</span></span>
                <app-score mode="bar" [value]="round(g.avg)" />
              </li>
            }
          </ul>
        }

        <h2 class="section-title">Your top wines</h2>
        <ul class="list">
          @for (w of top(); track w.id) {
            <li>
              <a class="list-item" [routerLink]="['/wine', w.id]">
                <app-photo class="thumb" [photoId]="w.photoId" [fallbackUrl]="w.imageUrl" [alt]="w.name" />
                <div class="grow">
                  <div class="title">{{ w.name }}</div>
                  <div class="muted small ellipsis">{{ w.winery ? w.winery + ' · ' : '' }}{{ vintage(w) }}</div>
                </div>
                <app-score mode="badge" [value]="w.score" />
              </a>
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class InsightsPage {
  protected wines = inject(WineService);
  protected all = this.wines.wines;
  protected fmt = formatScore;
  protected vintage = vintageLabel;
  protected round = (n: number) => Math.round(n * 10) / 10;

  protected avg = computed(() => this.round(average(this.all().map((w) => w.score))));
  protected greats = computed(() => this.all().filter((w) => w.score >= 9).length);

  protected histogram = computed(() => {
    const counts = Array.from({ length: 11 }, () => 0);
    for (const w of this.all()) counts[w.score]++;
    const max = Math.max(1, ...counts);
    return counts.map((count, score) => ({ score, count, height: (count / max) * 82 }));
  });
  protected histogramLabel = computed(
    () =>
      'Number of wines per score: ' +
      this.histogram()
        .filter((b) => b.count)
        .map((b) => `${b.score}: ${b.count}`)
        .join(', '),
  );

  protected byType = computed<Group[]>(() => {
    const groups = WINE_TYPES.map((t) => ({ ...summarize(this.all().filter((w) => w.type === t.id), t.label), color: t.color }));
    const untyped = summarize(this.all().filter((w) => !w.type), 'Unspecified');
    return [...groups, { ...untyped, color: 'var(--border)' }].filter((g) => g.count > 0);
  });
  protected byGrape = computed(() => groupBy(this.all(), (w) => w.grape));
  protected byRegion = computed(() => groupBy(this.all(), (w) => w.region));
  protected top = computed(() =>
    [...this.all()].sort((a, b) => b.score - a.score || b.tastedOn.localeCompare(a.tastedOn)).slice(0, 5),
  );
}

function summarize(list: Wine[], name: string): Group {
  return { name, count: list.length, avg: average(list.map((w) => w.score)) };
}

/** Top 5 values of a free-text field by average score (case-insensitive grouping). */
function groupBy(list: Wine[], key: (w: Wine) => string | null): Group[] {
  const map = new Map<string, { name: string; items: Wine[] }>();
  for (const w of list) {
    const raw = key(w)?.trim();
    if (!raw) continue;
    const k = raw.toLowerCase();
    const g = map.get(k) ?? { name: raw, items: [] };
    g.items.push(w);
    map.set(k, g);
  }
  return [...map.values()]
    .map((g) => summarize(g.items, g.name))
    .sort((a, b) => b.avg - a.avg || b.count - a.count)
    .slice(0, 5);
}
