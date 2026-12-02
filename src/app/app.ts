import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { ToastService } from './core/toast.service';
import { WineService } from './core/wine.service';
import { Icon } from './shared/icon';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="content">
      @if (wines.loadError(); as err) {
        <p class="alert error">Your wines couldn’t be loaded: {{ err }}</p>
      }
      <router-outlet />
    </main>

    <nav class="tabbar" aria-label="Main">
      <a routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">
        <app-icon name="glass" /><span>Wines</span>
      </a>
      <a routerLink="/rate" class="tab-primary" aria-label="Rate a wine">
        <span class="fab"><app-icon name="plus" [size]="28" /></span><span>Rate</span>
      </a>
      <a routerLink="/insights" routerLinkActive="active"><app-icon name="chart" /><span>Insights</span></a>
      <a routerLink="/settings" routerLinkActive="active"><app-icon name="settings" /><span>Settings</span></a>
    </nav>

    @if (updateReady()) {
      <div class="update-banner" role="status">
        <span>A new version is available.</span>
        <button class="btn primary sm" type="button" (click)="reload()">Update</button>
      </div>
    }

    @if (toast.message(); as m) {
      <div class="toast" [class.error]="m.error" role="status" aria-live="polite">{{ m.text }}</div>
    }
  `,
})
export class App {
  protected toast = inject(ToastService);
  protected wines = inject(WineService);
  private swUpdate = inject(SwUpdate);
  protected updateReady = signal(false);

  constructor() {
    // Installed app: offer to reload when a new version has been deployed.
    if (this.swUpdate.isEnabled) {
      this.swUpdate.versionUpdates.subscribe((e) => {
        if (e.type === 'VERSION_READY') this.updateReady.set(true);
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void this.swUpdate.checkForUpdate().catch(() => undefined);
      });
    }
  }

  protected reload(): void {
    document.location.reload();
  }
}
