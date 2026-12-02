import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { requestPersistentStorage } from '../core/db';
import { errorMessage, today } from '../core/models';
import { ToastService } from '../core/toast.service';
import { WineService } from '../core/wine.service';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-settings',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page">
      <header class="page-head"><h1>Settings</h1></header>

      <div class="card stack">
        <span class="label">Where your wines are kept</span>
        <p class="muted">
          Everything you rate, including photos, is saved only in this browser on this device.
          There’s no account and nothing is uploaded. Clearing your browser data, or uninstalling
          the app, deletes it, so export a backup now and then.
        </p>
        <div class="muted small">
          {{ wines.wines().length }} {{ wines.wines().length === 1 ? 'wine' : 'wines' }}
          @if (usage()) { · about {{ usage() }} used }
          · {{ persisted() ? 'protected from automatic cleanup' : 'the browser may clear it if space runs low' }}
        </div>
      </div>

      <div class="card stack">
        <span class="label">Backup</span>
        <p class="muted small">
          A backup is one file with all your wines and photos. Import it on another phone or computer
          to move your journal there. Wines already on that device are kept.
        </p>
        <div class="row wrap">
          <button class="btn primary icon-label" type="button" (click)="export()" [disabled]="busy() || !wines.wines().length">
            <app-icon name="download" [size]="20" /> Export backup
          </button>
          <label class="btn icon-label" [class.disabled]="busy()">
            <app-icon name="upload" [size]="20" /> Import backup
            <input type="file" accept="application/json,.json" hidden (change)="import($event)" [disabled]="busy()" />
          </label>
        </div>
      </div>

      <div class="card stack">
        <span class="label">Start over</span>
        <p class="muted small">Deletes every wine and photo from this device. This can’t be undone.</p>
        <button class="btn ghost danger icon-label" type="button" (click)="deleteAll()" [disabled]="busy() || !wines.wines().length">
          <app-icon name="trash" [size]="20" /> Delete all wines
        </button>
      </div>

      <p class="muted small center">
        Scores run from 0 (undrinkable) to 10 (outstanding).<br />
        Bottle details can be filled in from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener">Open Food Facts</a>.
      </p>
    </section>
  `,
})
export class SettingsPage {
  protected wines = inject(WineService);
  private toast = inject(ToastService);
  protected busy = signal(false);
  protected usage = signal<string | null>(null);
  protected persisted = signal(false);

  constructor() {
    void this.refreshStorage();
  }

  private async refreshStorage(): Promise<void> {
    try {
      this.persisted.set((await navigator.storage?.persisted?.()) ?? false);
      const est = await navigator.storage?.estimate?.();
      if (est?.usage != null) this.usage.set(formatBytes(est.usage));
    } catch {
      // Storage details are informational only.
    }
  }

  protected async export(): Promise<void> {
    this.busy.set(true);
    try {
      const blob = await this.wines.exportBackup();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `wine-ratings-${today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      this.persisted.set(await requestPersistentStorage());
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async import(event: Event): Promise<void> {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    this.busy.set(true);
    try {
      const n = await this.wines.importBackup(file);
      this.toast.show(`Imported ${n} ${n === 1 ? 'wine' : 'wines'}`);
      await this.refreshStorage();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  protected async deleteAll(): Promise<void> {
    const n = this.wines.wines().length;
    if (!confirm(`Delete all ${n} wines and their photos from this device? This can’t be undone.`)) return;
    this.busy.set(true);
    try {
      await this.wines.deleteEverything();
      this.toast.show('All wines deleted');
      await this.refreshStorage();
    } catch (e) {
      this.toast.error(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}

function formatBytes(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
