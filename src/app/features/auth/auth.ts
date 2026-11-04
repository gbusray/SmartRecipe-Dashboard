import { Component, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';

export interface SelectionAllergen {
  key: string;
  translationPath: string;
  selected: boolean;
}

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './auth.html'
})

export class Auth implements OnInit {

  public isLoginMode: WritableSignal<boolean> = signal(true);
  public returnUrl: string = '/dashboard';

  // Database-ready onboarding allergen options using the global dictionary
  public allergenList: WritableSignal<SelectionAllergen[]> = signal([
    { key: 'gluten_free', translationPath: 'ALLERGENS.GLUTEN_FREE', selected: false },
    { key: 'dairy_free',  translationPath: 'ALLERGENS.DAIRY_FREE',  selected: false },
    { key: 'no_tomato',   translationPath: 'ALLERGENS.NO_TOMATO',   selected: false },
    { key: 'no_mint',     translationPath: 'ALLERGENS.NO_MINT',     selected: false }
  ]);

  constructor(
    private router: Router,
    private route: ActivatedRoute,
    private authService: AuthService
  ) {}

  public ngOnInit(): void {
    // Eğer kullanıcı yasaklı bir rotadan (örn: /chat?recipeId=123) geldiyse o URL'i yakala
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
  }

  public toggleMode(): void {
    this.isLoginMode.update(mode => !mode);
  }

  // Toggles the custom visual checkbox status
  public toggleAllergen(index: number): void {
    this.allergenList.update(list => {
      const updated = [...list];
      updated[index] = { ...updated[index], selected: !updated[index].selected };
      return updated;
    });
  }

  public continueWithGoogle(): void {
    this.authService.login();
    this.router.navigateByUrl(this.returnUrl);
  }

  public submitAuth(event: Event): void {
    event.preventDefault();
    
    // Eğer kayıt (sign up) oluyorsak seçtiği alerjenleri de servise gönderelim
    const chosenAllergens = this.allergenList()
      .filter(a => a.selected)
      .map(a => a.key);
      
    this.authService.login(chosenAllergens); // Kilidi aç ve profili yükle!
    this.router.navigateByUrl(this.returnUrl);
  }

}