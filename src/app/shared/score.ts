import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { SCORE_LABELS, formatScore, scoreLabel } from '../core/models';

/**
 * 0–10 wine score.
 *  - `mode="pick"`: editable, two-way `[(value)]`, null until a score is chosen (0 is a real score).
 *  - `mode="badge"`: round score badge for lists.
 *  - `mode="bar"`: number, filled bar and word, for detail pages and averages.
 */
@Component({
  selector: 'app-score',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (mode()) {
      @case ('pick') {
        <div class="score-picker">
          <div class="score-readout" aria-live="polite">
            <span class="score-big">{{ value() ?? '–' }}</span><span class="score-of">/10</span>
            <span class="score-word">{{ value() == null ? 'Tap a score' : word() }}</span>
          </div>
          <div class="score-scale" role="radiogroup" aria-label="Score from 0 to 10" (keydown)="onKey($event)">
            @for (n of scale; track n) {
              <button type="button" role="radio" class="score-step" [style.--i]="n"
                [class.filled]="value() != null && n <= value()!" [class.selected]="n === value()"
                [attr.aria-checked]="n === value()" [attr.aria-label]="n + ' out of 10, ' + labels[n]"
                [attr.tabindex]="n === (value() ?? 0) ? 0 : -1" (click)="value.set(n)">{{ n }}</button>
            }
          </div>
          <div class="score-ends"><span>Undrinkable</span><span>Outstanding</span></div>
        </div>
      }
      @case ('badge') {
        <span class="score-badge" [class]="tier()" [attr.aria-label]="text() + ' out of 10'">
          {{ text() }}<small>/10</small>
        </span>
      }
      @default {
        <span class="score-bar" [class]="tier()" [attr.aria-label]="text() + ' out of 10, ' + word()">
          <span class="score-num">{{ text() }}<small>/10</small></span>
          <span class="score-track" aria-hidden="true"><span class="score-fill" [style.width.%]="(value() ?? 0) * 10"></span></span>
          <span class="score-word">{{ word() }}</span>
        </span>
      }
    }
  `,
})
export class Score {
  value = model<number | null>(null);
  mode = input<'pick' | 'badge' | 'bar'>('bar');

  protected scale = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  protected labels = SCORE_LABELS;
  protected word = computed(() => scoreLabel(this.value()));
  protected text = computed(() => formatScore(this.value()));
  protected tier = computed(() => {
    const v = this.value() ?? 0;
    return v >= 8 ? 'tier-top' : v >= 6 ? 'tier-good' : v >= 4 ? 'tier-mid' : 'tier-low';
  });

  protected onKey(e: KeyboardEvent): void {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    let next: number | undefined;
    if (step) next = Math.max(0, Math.min(10, (this.value() ?? (step > 0 ? -1 : 11)) + step));
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 10;
    if (next === undefined) return;
    e.preventDefault();
    this.value.set(next);
    const group = e.currentTarget as HTMLElement;
    queueMicrotask(() => (group.children[next] as HTMLElement | undefined)?.focus());
  }
}
