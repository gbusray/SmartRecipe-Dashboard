import { effect, Injectable, signal, WritableSignal } from '@angular/core';

export interface UserProfile {
  name: string;
  email: string;
  activeAllergens: string[];
}

@Injectable({
  providedIn: 'root'
})
export class AuthService { 
  public isLoggedIn: WritableSignal<boolean> = signal(false);
   public currentUser: WritableSignal<UserProfile | null> = signal(null);

  constructor() {
    const storedUser = localStorage.getItem('smartrecipe_user');
    if (storedUser) {
      this.currentUser.set(JSON.parse(storedUser));
      this.isLoggedIn.set(true);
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

  public login(selectedAllergens: string[] = []): void {
    this.isLoggedIn.set(true);
    this.currentUser.set({
      name: 'Gevher Büşra',
      email: 'gevherbusra@smartrecipe.app',
      activeAllergens: selectedAllergens.length > 0 ? selectedAllergens : ['gluten_free', 'dairy_free'] // Seçilmediyse varsayılanları ata
    });
  }

  public logout(): void {
    this.isLoggedIn.set(false);
    this.currentUser.set(null);
    // LocalStorage temizleme işini yukarıdaki effect() otomatik halledecek!
  }
}