import { Injectable, signal, WritableSignal } from '@angular/core';

export interface UserProfile {
  name: string;
  email: string;
  activeAllergens: string[];
}

@Injectable({
  providedIn: 'root' // Bu sayede tüm uygulama bu servise ulaşabilir!
})
export class AuthService {
  // Başlangıçta kimse giriş yapmamış durumda
  public isLoggedIn: WritableSignal<boolean> = signal(false);
  
  // Giriş yapıldığında senin o şık profilin buraya yüklenecek
  public currentUser: WritableSignal<UserProfile | null> = signal(null);

  constructor() {}

  // Sisteme giriş yapmamızı sağlayan sahte (mock) fonksiyon
  public login(selectedAllergens: string[] = []): void {
    this.isLoggedIn.set(true);
    this.currentUser.set({
      name: 'Gevher Büşra',
      email: 'gevherbusra@smartrecipe.app',
      activeAllergens: selectedAllergens.length > 0 ? selectedAllergens : ['gluten_free', 'dairy_free'] // Seçilmediyse varsayılanları ata
    });
  }

  // Çıkış yapma fonksiyonu (Profil sayfasında kullanacağız)
  public logout(): void {
    this.isLoggedIn.set(false);
    this.currentUser.set(null);
  }
}