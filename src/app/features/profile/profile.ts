import { Component, effect, OnInit, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';

export interface ProfileAllergen {
  key: string;
  translationPath: string;
  selected: boolean;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './profile.html'
})
export class Profile implements OnInit {
  public userName = signal('');
  public userEmail = signal('');
  public showSuccess = signal(false);

  // Global alerjen sözlüğümüze bağlı, veri tabanı dostu yapı
  public allergenList: WritableSignal<ProfileAllergen[]> = signal([
    { key: 'gluten_free', translationPath: 'ALLERGENS.GLUTEN_FREE', selected: false },
    { key: 'dairy_free',  translationPath: 'ALLERGENS.DAIRY_FREE',  selected: false },
    { key: 'no_tomato',   translationPath: 'ALLERGENS.NO_TOMATO',   selected: false },
    { key: 'no_mint',     translationPath: 'ALLERGENS.NO_MINT',     selected: false }
  ]);

  constructor(private router: Router, private authService: AuthService) {
  // Sync form fields and allergen toggles whenever backend/service user updates
    effect(() => {
      const user = this.authService.currentUser();
      if (user) {
        this.userName.set(user.name);
        this.userEmail.set(user.email);

        this.allergenList.update((list) =>
          list.map((allergen) => ({
            ...allergen,
            selected: user.activeAllergens.includes(allergen.key),
          }))
        );
      }
    });
  }

  public ngOnInit(): void {
    this.authService.syncProfileFromBackend();
  }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public toggleAllergen(index: number): void {
    this.allergenList.update(list => {
      const updated = [...list];
      updated[index] = { ...updated[index], selected: !updated[index].selected };
      return updated;
    });
  }

  public updateName(event: Event): void {
    this.userName.set((event.target as HTMLInputElement).value);
  }

  public updateEmail(event: Event): void {
    this.userEmail.set((event.target as HTMLInputElement).value);
  }

  public saveProfile(): void {
    const chosenAllergens = this.allergenList()
      .filter(a => a.selected)
      .map(a => a.key);

    // Update immediate UI state and persist allergen selection to PostgreSQL
    this.authService.currentUser.set({
      name: this.userName(),
      email: this.userEmail(),
      activeAllergens: chosenAllergens
    });
    this.authService.updateActiveAllergens(chosenAllergens);
    
    this.showSuccess.set(true);
    setTimeout(() => this.showSuccess.set(false), 3000);
  }

  public logout(): void {
    this.authService.logout();
    this.router.navigate(['/auth']);
  }
}