import { effect, inject, Injectable, signal, WritableSignal } from '@angular/core';
import { ApiService } from './api.service';

export interface UserProfile {
  name: string;
  email: string;
  activeAllergens: string[];
}

@Injectable({
  providedIn: 'root'
})
export class AuthService { 
  private readonly apiService = inject(ApiService);
  public isLoggedIn: WritableSignal<boolean> = signal(false);
  public currentUser: WritableSignal<UserProfile | null> = signal(null);

  constructor() {
    const storedUser = localStorage.getItem('smartrecipe_user');
    if (storedUser) {
      this.currentUser.set(JSON.parse(storedUser));
      this.isLoggedIn.set(true);
    }
    // Fetch live profile from PostgreSQL if user session is active
    if (this.isLoggedIn()) {
      this.syncProfileFromBackend();
    }
  
    effect(() => {
      const user = this.currentUser();
      if (user) {
        localStorage.setItem('smartrecipe_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('smartrecipe_user');
      }
    });
  }

  public syncProfileFromBackend(): void {
    this.apiService.getProfile().subscribe({
      next: (profile) => {
        this.currentUser.set(profile);
        this.isLoggedIn.set(true);
      },
      error: (err) => {
        console.error('Failed to sync profile from FastAPI backend:', err);
      },
    });
  }

  public login(selectedAllergens: string[] = []): void {
    const allergensToSave =
      selectedAllergens.length > 0 ? selectedAllergens : ['gluten_free', 'dairy_free'];

    this.isLoggedIn.set(true);
    this.apiService.updateRestrictions(allergensToSave).subscribe({
      next: (profile) => {
        this.currentUser.set(profile);
      },
      error: () => {
        // Fallback so UI remains usable even if backend is temporarily offline
        this.currentUser.set({
          name: 'Gevher Büşra',
          email: 'gevherbusra@smartrecipe.app',
          activeAllergens: allergensToSave,
        });
      },
    });
  }

  public updateActiveAllergens(selectedAllergens: string[]): void {
    this.apiService.updateRestrictions(selectedAllergens).subscribe({
      next: (updatedProfile) => {
        this.currentUser.set(updatedProfile);
      },
      error: (err) => {
        console.error('Failed to update restrictions in PostgreSQL:', err);
      },
    });
  }

  public logout(): void {
    this.isLoggedIn.set(false);
    this.currentUser.set(null);
  }
}