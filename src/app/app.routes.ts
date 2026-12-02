import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/cellar.page').then((m) => m.CellarPage) },
  { path: 'rate', loadComponent: () => import('./pages/rate.page').then((m) => m.RatePage) },
  { path: 'wine/:id', loadComponent: () => import('./pages/wine.page').then((m) => m.WinePage) },
  { path: 'insights', loadComponent: () => import('./pages/insights.page').then((m) => m.InsightsPage) },
  { path: 'settings', loadComponent: () => import('./pages/settings.page').then((m) => m.SettingsPage) },
  { path: '**', redirectTo: '' },
];
