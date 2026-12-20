import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', loadComponent: () => import('./features/dashboard').then(m => m.DashboardComponent) },
  { path: 'category/:category', loadComponent: () => import('./features/dashboard').then(m => m.DashboardComponent) },
  { path: 'favorites', loadComponent: () => import('./features/dashboard').then(m => m.DashboardComponent) },
  { path: 'recent', loadComponent: () => import('./features/dashboard').then(m => m.DashboardComponent) },
  { path: 'tool/:id', loadComponent: () => import('./features/tool-page').then(m => m.ToolPageComponent) },
  { path: 'settings', loadComponent: () => import('./features/settings').then(m => m.SettingsComponent) },
  { path: 'privacy', loadComponent: () => import('./features/settings').then(m => m.PrivacyComponent) },
  { path: 'workflows', loadComponent: () => import('./features/workflows').then(m => m.WorkflowsComponent) },
  { path: '**', redirectTo: '' },
];
