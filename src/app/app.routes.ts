import { Routes } from '@angular/router';
import { Chat } from './features/chat/chat';
import { Dashboard } from './features/dashboard/dashboard';
import { RecipeDetail } from './features/recipe/recipe-detail';
import { Profile } from './features/profile/profile';
import { Auth } from './features/auth/auth';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

  //Public Routes
  { path: 'auth', component: Auth },
  { path: 'dashboard', component: Dashboard },
  { path: 'recipe/:id', component: RecipeDetail },

  //Protected Routes
  { path: 'chat', component: Chat, canActivate: [authGuard] },
  { path: 'profile', component: Profile, canActivate: [authGuard] },
  { path: 'cnn-engine',
    loadComponent: () =>
      import('./features/cnn-engine/cnn-engine').then((m) => m.CnnEngine),
  },

  // If no routes matches, routes forward it to Dashboard (404 Fallback)
  { path: '**', redirectTo: 'dashboard' }
  
];