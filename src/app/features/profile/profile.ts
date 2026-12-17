import { Component, computed, effect, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { ApiService, DietaryRestrictionDto } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

export interface ProfileAllergen {
  key: string;
  translationPath: string;
  fallbackLabel: string;
  selected: boolean;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './profile.html'
})

export class Profile implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly translate = inject(TranslateService);

  public userName = signal('');
  public userEmail = signal('');
  public userAvatarUrl = computed(() => this.authService.currentUser()?.avatarUrl || null);
  public avatarFailed = signal(false);
  public showSuccess = signal(false);
  public profileError = signal<string | null>(null);
  public customTagInput = signal('');
  public customTagStatus = signal<string | null>(null);
  public isAddingCustomTag = signal(false);
  public allergenSearchQuery = signal('');

  // Password create/change form state
  public hasPassword = computed(() => this.authService.currentUser()?.hasPassword !== false);
  public isPasswordFormOpen = signal(false);
  public currentPassword = signal('');
  public newPassword = signal('');
  public confirmNewPassword = signal('');
  public isChangingPassword = signal(false);
  public passwordSuccess = signal<string | null>(null);
  public passwordError = signal<string | null>(null);

  public allergenList: WritableSignal<ProfileAllergen[]> = signal([]);

  public filteredAllergens = computed(() => {
    const query = this.allergenSearchQuery().trim().toLowerCase();
    const items = this.allergenList();

    const matched = !query
      ? [...items]
      : items.filter((item) => {
          const label = this.getAllergenLabel(item).toLowerCase();
          const key = item.key.toLowerCase();
          const fallback = (item.fallbackLabel || '').toLowerCase();
          return (
            label.includes(query) ||
            key.includes(query) ||
            fallback.includes(query) ||
            this.isOtherItem(item)
          );
        });

    const getPriority = (item: ProfileAllergen): number => {
      if (this.isOtherItem(item)) return 2;
      return item.selected ? 0 : 1;
    };

    return matched.sort((a, b) => {
      const priorityDiff = getPriority(a) - getPriority(b);
      if (priorityDiff !== 0) return priorityDiff;
      return this.getAllergenLabel(a).localeCompare(this.getAllergenLabel(b), 'tr');
    });
  });

  constructor() {
  // Sync form fields and allergen toggles whenever backend/service user updates
    effect(() => {
      const user = this.authService.currentUser();
      if (user) {
        this.userName.set(user.name);
        this.userEmail.set(user.email);
        this.syncSelectedAllergens(user.activeAllergens);
      }
    });
  }

  public ngOnInit(): void {
    this.loadRestrictionsAndProfile();
  }

  public isOtherItem(allergen: ProfileAllergen): boolean {
    return (
      allergen.key.toLowerCase() === 'other' ||
      allergen.translationPath === 'ALLERGENS.OTHER'
    );
  }

  public isOtherSelected(): boolean {
    return this.allergenList().some((item) => this.isOtherItem(item) && item.selected);
  }

  public getAllergenLabel(allergen: ProfileAllergen): string {
    if (allergen.key.startsWith('custom_')) {
      return allergen.fallbackLabel;
    }
    const translated = this.translate.instant(allergen.translationPath);
    if (translated && translated !== allergen.translationPath) {
      return translated;
    }
    return allergen.fallbackLabel || allergen.key;
  }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public updateAllergenSearch(event: Event): void {
    this.allergenSearchQuery.set((event.target as HTMLInputElement).value);
  }

  public clearAllergenSearch(): void {
    this.allergenSearchQuery.set('');
  }

  public toggleAllergenByKey(key: string): void {
    this.allergenList.update((list) =>
      list.map((item) =>
        item.key === key ? { ...item, selected: !item.selected } : item
      )
    );
  }

  public toggleAllergen(index: number): void {
    this.allergenList.update((list) => {
      const updated = [...list];
      const current = updated[index];
      if (!current) {
        return list;
      }
      updated[index] = { ...current, selected: !current.selected };
      return updated;
    });
  }

  public updateCustomTagInput(event: Event): void {
    this.customTagInput.set((event.target as HTMLInputElement).value);
  }

  public addCustomTag(): void {
    const rawLabel = this.customTagInput().trim();
    if (!rawLabel || this.isAddingCustomTag()) {
      return;
    }

    this.isAddingCustomTag.set(true);
    this.customTagStatus.set(null)

    this.apiService.addCustomRestriction(rawLabel).subscribe({
      next: (created: DietaryRestrictionDto) => {
        const currentSelectedCodes = this.allergenList()
          .filter((a) => a.selected && !this.isOtherItem(a))
          .map((a) => a.key);

        const nextSelectedCodes = Array.from(new Set([...currentSelectedCodes, created.code]));

        this.apiService.updateRestrictions(nextSelectedCodes).subscribe({
          next: (updatedProfile) => {
            this.authService.currentUser.set(updatedProfile);

            const mapped = this.mapDtoToAllergen(created, true);
            this.allergenList.update((list) => {
              const exists = list.some((item) => item.key === mapped.key);
              const baseList = exists
                ? list.map((item) =>
                    item.key === mapped.key ? { ...item, selected: true } : item
                  )
                : [...list, mapped];

              return baseList.map((item) => ({
                ...item,
                selected: this.isOtherItem(item)
                  ? item.selected
                  : updatedProfile.activeAllergens.includes(item.key),
              }));
            });

            this.customTagInput.set('');
            this.isAddingCustomTag.set(false);
            this.customTagStatus.set(
              `"${created.description || rawLabel}" etiketi eklendi ve kaydedildi.`
            );
            setTimeout(() => this.customTagStatus.set(null), 3000);
          },
          error: (err) => {
            console.error('Failed to persist custom tag to user profile:', err);
            this.isAddingCustomTag.set(false);
            this.customTagStatus.set('Etiket oluşturuldu ama profile kaydedilirken hata oluştu.');
          },
        });
      },
      error: (err) => {
        console.error('Failed to add custom restriction tag:', err);
        this.isAddingCustomTag.set(false);
        this.customTagStatus.set('Etiket eklenirken hata oluştu.');
      },
    });
  }

  public updateName(event: Event): void {
    this.userName.set((event.target as HTMLInputElement).value);
  }

  public updateEmail(event: Event): void {
    this.userEmail.set((event.target as HTMLInputElement).value);
  }

  public updatePasswordField(
    field: 'current' | 'new' | 'confirm',
    event: Event
  ): void {
    const val = (event.target as HTMLInputElement).value;
    if (field === 'current') this.currentPassword.set(val);
    else if (field === 'new') this.newPassword.set(val);
    else this.confirmNewPassword.set(val);
  }

  public togglePasswordForm(): void {
    this.isPasswordFormOpen.update((v) => !v);
    this.passwordError.set(null);
  }

  public submitChangePassword(event: Event): void {
    event.preventDefault();
    if (this.isChangingPassword()) return;

    this.passwordError.set(null);
    this.passwordSuccess.set(null);

    const requiresCurrent = this.hasPassword();
    const currentVal = this.currentPassword();
    const newVal = this.newPassword();
    const confirmVal = this.confirmNewPassword();

    if (requiresCurrent && !currentVal) {
      this.passwordError.set(this.translate.instant('PROFILE.PASSWORD_CURRENT_REQUIRED'));
      return;
    }
    if (newVal.length < 6) {
      this.passwordError.set(this.translate.instant('AUTH.ERROR_PASSWORD_SHORT'));
      return;
    }
    if (newVal !== confirmVal) {
      this.passwordError.set(this.translate.instant('AUTH.ERROR_PASSWORD_MISMATCH'));
      return;
    }

    this.isChangingPassword.set(true);
    this.authService.changePassword(requiresCurrent ? currentVal : null, newVal).subscribe({
      next: () => {
        this.isChangingPassword.set(false);
        this.currentPassword.set('');
        this.newPassword.set('');
        this.confirmNewPassword.set('');
        this.authService.syncProfileFromBackend();
        this.passwordSuccess.set(
          this.translate.instant(
            requiresCurrent ? 'PROFILE.PASSWORD_SUCCESS' : 'PROFILE.PASSWORD_CREATED_SUCCESS'
          )
        );
        setTimeout(() => this.passwordSuccess.set(null), 4000);
      },
      error: (err) => {
        this.isChangingPassword.set(false);
        this.passwordError.set(
          err?.error?.detail || this.translate.instant('PROFILE.PASSWORD_ERROR')
        );
      },
    });
  }

  public saveProfile(): void {
    this.profileError.set(null);
    const chosenAllergens = this.allergenList()
      .filter((a) => a.selected && !this.isOtherItem(a))
      .map((a) => a.key);

    const cleanName = this.userName().trim();
    const cleanEmail = this.userEmail().trim();

    this.apiService
      .updateProfile({ name: cleanName, email: cleanEmail })
      .pipe(switchMap(() => this.apiService.updateRestrictions(chosenAllergens)))
      .subscribe({
        next: (updatedProfile) => {
          this.authService.currentUser.set(updatedProfile);
          this.showSuccess.set(true);
          setTimeout(() => this.showSuccess.set(false), 3000);
        },
        error: (err) => {
          console.error('Failed to save profile:', err);
          this.profileError.set(
            err?.error?.detail || this.translate.instant('AUTH.ERROR_GENERIC')
          );
        },
      });
  }

  public logout(): void {
    this.authService.logout();
    this.router.navigate(['/auth']);
  }

  private loadRestrictionsAndProfile(): void {
    this.apiService.getDietaryRestrictions().subscribe({
      next: (items) => {
        this.apiService.getProfile().subscribe({
          next: (profile) => {
            this.authService.currentUser.set(profile);
            const mapped = items.map((dto) =>
              this.mapDtoToAllergen(dto, profile.activeAllergens.includes(dto.code))
            );
            this.allergenList.set(mapped);
          },
          error: () => {
            const fallbackCodes = this.authService.currentUser()?.activeAllergens ?? [];
            this.allergenList.set(
              items.map((dto) =>
                this.mapDtoToAllergen(dto, fallbackCodes.includes(dto.code))
              )
            );
          },
        });
      },
      error: (err) => console.error('Failed to load dietary restrictions:', err),
    });
  }

  private syncSelectedAllergens(activeCodes: string[]): void {
    this.allergenList.update((list) =>
      list.map((allergen) => ({
        ...allergen,
        selected: this.isOtherItem(allergen)
          ? allergen.selected
          : activeCodes.includes(allergen.key),
      }))
    );
  }

  private mapDtoToAllergen(dto: DietaryRestrictionDto, selected: boolean): ProfileAllergen {
    return {
      key: dto.code,
      translationPath: dto.i18nKey,
      fallbackLabel: dto.description || dto.code,
      selected,
    };
  }
}