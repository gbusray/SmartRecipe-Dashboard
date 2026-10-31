import { Routes } from '@angular/router';
import { Chat } from './features/chat/chat';
import { Dashboard } from './features/dashboard/dashboard';
import { RecipeDetail } from './features/recipe/recipe-detail';

export const routes: Routes = [
  { path: '', redirectTo: 'chat', pathMatch: 'full' },
  { path: 'chat', component: Chat },
  { path: 'dashboard', component: Dashboard },
  { path: 'recipe/:id', component: RecipeDetail }
];