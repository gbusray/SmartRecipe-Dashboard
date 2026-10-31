import { Routes } from '@angular/router';
import { Chat } from './features/chat/chat';
import { Dashboard } from './features/dashboard/dashboard';

export const routes: Routes = [
  { path: '', redirectTo: 'chat', pathMatch: 'full' },
  { path: 'chat', component: Chat },
  { path: 'dashboard', component: Dashboard }
];