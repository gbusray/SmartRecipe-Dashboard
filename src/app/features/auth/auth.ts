import {
  AfterViewInit,
  Component,
  computed,
  ElementRef,
  inject,
  NgZone,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  WritableSignal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { ApiService, DietaryRestrictionDto } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { environment } from '../../../environments/environment';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

export type AuthViewMode = 'login' | 'signup' | 'forgot' | 'reset';

export interface SelectionAllergen {
  key: string;
  translationPath: string;
  fallbackLabel: string;
  selected: boolean;
}

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './auth.html',
})
export class Auth implements OnInit, AfterViewInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly ngZone = inject(NgZone);

  @ViewChild('googleBtnContainer')
  private googleBtnContainer?: ElementRef<HTMLDivElement>;

  public readonly hasGoogleClientId = Boolean(environment.googleClientId?.trim());
  private googleInitialized = false;
  private googleRetryTimer: ReturnType<typeof setInterval> | null = null;

  public viewMode: WritableSignal<AuthViewMode> = signal('login');
  public returnUrl: string = '/dashboard';

  // Form fields
  public fullName = signal('');
  public email = signal('');
  public password = signal('');
  public resetCode = signal('');
  public newPassword = signal('');
  public confirmNewPassword = signal('');

  // Status & feedback signals
  public isSubmitting = signal(false);
  public errorMessage = signal<string | null>(null);
  public successMessage = signal<string | null>(null);
  public devResetCodeHint = signal<string | null>(null);

  // Expanded dietary restrictions (loaded live from PostgreSQL)
  public allergenList: WritableSignal<SelectionAllergen[]> = signal([]);
  public allergenSearchQuery = signal('');
  public customTagInput = signal('');
  public isAddingCustomTag = signal(false);
  public customTagStatus = signal<string | null>(null);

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

    const getPriority = (item: SelectionAllergen): number => {
      if (this.isOtherItem(item)) return 2;
      return item.selected ? 0 : 1;
    };

    return matched.sort((a, b) => {
      const diff = getPriority(a) - getPriority(b);
      if (diff !== 0) return diff;
      return this.getAllergenLabel(a).localeCompare(this.getAllergenLabel(b), 'tr');
    });
  });

  public ngOnInit(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/dashboard';
    this.loadDietaryRestrictions();
  }

  public ngAfterViewInit(): void {
    if (this.hasGoogleClientId) {
      this.scheduleGoogleButtonRender();
    }
  }

  public ngOnDestroy(): void {
    if (this.googleRetryTimer !== null) {
      clearInterval(this.googleRetryTimer);
      this.googleRetryTimer = null;
    }
  }

  public isLoginMode(): boolean {
    return this.viewMode() === 'login';
  }

  public isSignupMode(): boolean {
    return this.viewMode() === 'signup';
  }

  public setMode(mode: AuthViewMode): void {
    this.viewMode.set(mode);
    this.errorMessage.set(null);
    if (mode !== 'reset') {
      this.devResetCodeHint.set(null);
    }
    if (mode === 'login' || mode === 'signup') {
      this.successMessage.set(null);
      if (this.hasGoogleClientId) {
        setTimeout(() => this.tryRenderGoogleButton(), 0);
      }
    }
  }

  public toggleMode(): void {
    this.setMode(this.viewMode() === 'login' ? 'signup' : 'login');
  }

  public openForgotPassword(event: Event): void {
    event.preventDefault();
    this.setMode('forgot');
  }

  public isOtherItem(allergen: SelectionAllergen): boolean {
    return (
      allergen.key.toLowerCase() === 'other' ||
      allergen.translationPath === 'ALLERGENS.OTHER'
    );
  }

  public isOtherSelected(): boolean {
    return this.allergenList().some((item) => this.isOtherItem(item) && item.selected);
  }

  public getAllergenLabel(allergen: SelectionAllergen): string {
    if (allergen.key.startsWith('custom_') || allergen.key.startsWith('pending_custom_')) {
      return allergen.fallbackLabel;
    }
    const translated = this.translate.instant(allergen.translationPath);
    if (translated && translated !== allergen.translationPath) {
      return translated;
    }
    return allergen.fallbackLabel || allergen.key;
  }

  public toggleAllergenByKey(key: string): void {
    this.allergenList.update((list) =>
      list.map((item) =>
        item.key === key ? { ...item, selected: !item.selected } : item
      )
    );
  }

  public updateAllergenSearch(event: Event): void {
    this.allergenSearchQuery.set((event.target as HTMLInputElement).value);
  }

  public clearAllergenSearch(): void {
    this.allergenSearchQuery.set('');
  }

  public updateCustomTagInput(event: Event): void {
    this.customTagInput.set((event.target as HTMLInputElement).value);
  }

  public addCustomTag(): void {
    const rawLabel = this.customTagInput().trim();
    if (!rawLabel || this.isAddingCustomTag()) {
      return;
    }

    // Stage custom tags locally during sign-up so they are created strictly owned by the new user ID
    const normalizedKey = `pending_custom_${rawLabel.toLowerCase().replace(/\s+/g, '_')}`;
    const staged: SelectionAllergen = {
      key: normalizedKey,
      translationPath: normalizedKey,
      fallbackLabel: rawLabel,
      selected: true,
    };

    this.allergenList.update((list) => {
      const exists = list.some((item) => item.key === staged.key);
      return exists
        ? list.map((item) =>
            item.key === staged.key ? { ...item, selected: true } : item
          )
        : [...list, staged];
    });

    this.customTagInput.set('');
    this.customTagStatus.set(`"${rawLabel}" ✓`);
    setTimeout(() => this.customTagStatus.set(null), 3000);
  }

  public updateField(
    field: 'name' | 'email' | 'password' | 'resetCode' | 'newPassword' | 'confirmNewPassword',
    event: Event
  ): void {
    const value = (event.target as HTMLInputElement).value;
    switch (field) {
      case 'name':
        this.fullName.set(value);
        break;
      case 'email':
        this.email.set(value);
        break;
      case 'password':
        this.password.set(value);
        break;
      case 'resetCode': {
        const sanitized = value.replace(/\D/g, '').slice(0, 6);
        (event.target as HTMLInputElement).value = sanitized;
        this.resetCode.set(sanitized);
        break;
      }
      case 'newPassword':
        this.newPassword.set(value);
        break;
      case 'confirmNewPassword':
        this.confirmNewPassword.set(value);
        break;
    }
  }

  public continueWithGoogle(): void {
    this.errorMessage.set(this.translate.instant('AUTH.GOOGLE_NOT_CONFIGURED'));
  }

  private scheduleGoogleButtonRender(): void {
    if (this.tryRenderGoogleButton()) {
      return;
    }
    let attempts = 0;
    this.googleRetryTimer = setInterval(() => {
      attempts += 1;
      if (this.tryRenderGoogleButton() || attempts >= 50) {
        if (this.googleRetryTimer !== null) {
          clearInterval(this.googleRetryTimer);
          this.googleRetryTimer = null;
        }
      }
    }, 100);
  }

  private tryRenderGoogleButton(): boolean {
    const gsi = window.google?.accounts?.id;
    const container = this.googleBtnContainer?.nativeElement;
    const clientId = environment.googleClientId?.trim();
    if (!gsi || !container || !clientId) {
      return false;
    }

    if (!this.googleInitialized) {
      gsi.initialize({
        client_id: clientId,
        callback: (response: { credential?: string }) => {
          this.ngZone.run(() => {
            if (response?.credential) {
              this.handleGoogleCredential(response.credential);
            }
          });
        },
      });
      this.googleInitialized = true;
    }

    container.innerHTML = '';
    gsi.renderButton(container, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      width: 340,
    });
    return true;
  }

  private handleGoogleCredential(idToken: string): void {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    this.authService.googleLogin(idToken).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.router.navigateByUrl(this.returnUrl);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.detail || this.translate.instant('AUTH.ERR_LOGIN_FAILED')
        );
      },
    });
  }

  public submitAuth(event: Event): void {
    event.preventDefault();
    if (this.isSubmitting()) return;

    this.errorMessage.set(null);
    this.successMessage.set(null);

    const mode = this.viewMode();
    if (mode === 'login') {
      this.handleLogin();
    } else if (mode === 'signup') {
      this.handleRegister();
    } else if (mode === 'forgot') {
      this.handleForgotPassword();
    } else {
      this.handleResetPassword();
    }
  }

  private handleLogin(): void {
    const emailVal = this.email().trim();
    const passVal = this.password();
    if (!emailVal || !passVal) return;

    this.isSubmitting.set(true);
    this.authService.login(emailVal, passVal).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.router.navigateByUrl(this.returnUrl);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.detail || this.translate.instant('AUTH.ERROR_INVALID_CREDENTIALS')
        );
      },
    });
  }

  private handleRegister(): void {
    const nameVal = this.fullName().trim();
    const emailVal = this.email().trim();
    const passVal = this.password();

    if (nameVal.length < 2) {
      this.errorMessage.set(this.translate.instant('AUTH.ERROR_NAME_SHORT'));
      return;
    }
    if (passVal.length < 6) {
      this.errorMessage.set(this.translate.instant('AUTH.ERROR_PASSWORD_SHORT'));
      return;
    }

    const selectedNonOther = this.allergenList().filter(
      (a) => a.selected && !this.isOtherItem(a)
    );
    const chosenStandardAllergens = selectedNonOther
      .filter((a) => !a.key.startsWith('pending_custom_'))
      .map((a) => a.key);
    const customLabels = selectedNonOther
      .filter((a) => a.key.startsWith('pending_custom_'))
      .map((a) => a.fallbackLabel);

    this.isSubmitting.set(true);
    this.authService
      .register({
        name: nameVal,
        email: emailVal,
        password: passVal,
        activeAllergens: chosenStandardAllergens,
        customRestrictions: customLabels,
      })
      .subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.router.navigateByUrl(this.returnUrl);
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(
            err?.error?.detail || this.translate.instant('AUTH.ERROR_GENERIC')
          );
        },
      });
  }

  private handleForgotPassword(): void {
    const emailVal = this.email().trim();
    if (!emailVal) return;

    this.isSubmitting.set(true);
    this.authService.forgotPassword(emailVal).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.resetCode.set('');
        this.newPassword.set('');
        this.confirmNewPassword.set('');
        this.devResetCodeHint.set(res.devResetCode || null);
        this.successMessage.set(this.translate.instant('AUTH.RESET_CODE_SENT'));
        this.viewMode.set('reset');
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.detail || this.translate.instant('AUTH.ERROR_GENERIC')
        );
      },
    });
  }

  private handleResetPassword(): void {
    const emailVal = this.email().trim();
    const codeVal = this.resetCode().trim();
    const newPassVal = this.newPassword();
    const confirmVal = this.confirmNewPassword();

    if (newPassVal.length < 6) {
      this.errorMessage.set(this.translate.instant('AUTH.ERROR_PASSWORD_SHORT'));
      return;
    }
    if (newPassVal !== confirmVal) {
      this.errorMessage.set(this.translate.instant('AUTH.ERROR_PASSWORD_MISMATCH'));
      return;
    }

    this.isSubmitting.set(true);
    this.authService.resetPassword(emailVal, codeVal, newPassVal).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.password.set('');
        this.resetCode.set('');
        this.newPassword.set('');
        this.confirmNewPassword.set('');
        this.devResetCodeHint.set(null);
        this.viewMode.set('login');
        this.successMessage.set(this.translate.instant('AUTH.RESET_SUCCESS'));
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(
          err?.error?.detail || this.translate.instant('AUTH.ERROR_GENERIC')
        );
      },
    });
  }

  private loadDietaryRestrictions(): void {
    this.apiService.getDietaryRestrictions().subscribe({
      next: (items) => {
        this.allergenList.set(items.map((dto) => this.mapDtoToAllergen(dto, false)));
      },
      error: (err) => {
        console.error('Failed to load dietary restrictions on signup:', err);
      },
    });
  }

  private mapDtoToAllergen(dto: DietaryRestrictionDto, selected: boolean): SelectionAllergen {
    return {
      key: dto.code,
      translationPath: dto.i18nKey,
      fallbackLabel: dto.description || dto.code,
      selected,
    };
  }
}
