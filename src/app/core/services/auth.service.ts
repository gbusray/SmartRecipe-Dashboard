import { effect, inject, Injectable, signal, WritableSignal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import {
  ApiService,
  AuthResponseDto,
  ForgotPasswordResponseDto,
  MessageResponseDto,
  UserProfileDto,
} from './api.service';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  hasPassword?: boolean;
  activeAllergens: string[];
}

const STORAGE_USER_KEY = 'smartrecipe_user';
const STORAGE_TOKEN_KEY = 'smartrecipe_token';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly apiService = inject(ApiService);
  public isLoggedIn: WritableSignal<boolean> = signal(false);
  public currentUser: WritableSignal<UserProfile | null> = signal(null);
  private accessToken: string | null = null;

  constructor() {
    const storedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
    const storedUser = localStorage.getItem(STORAGE_USER_KEY);

    // Require a valid stored JWT token alongside user profile for authenticated sessions
    if (storedToken && storedUser) {
      try {
        const parsed = JSON.parse(storedUser) as UserProfile;
        if (parsed && parsed.email) {
          this.accessToken = storedToken;
          this.currentUser.set(parsed);
          this.isLoggedIn.set(true);
          this.syncProfileFromBackend();
        }
      } catch {
        this.clearStorage();
      }
    } else {
      // Clear any legacy pre-JWT session state so the user signs in cleanly
      this.clearStorage();
    }

    effect(() => {
      const user = this.currentUser();
      if (user && this.accessToken) {
        localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
        localStorage.setItem(STORAGE_TOKEN_KEY, this.accessToken);
      } else {
        this.clearStorage();
      }
    });
  }

  public getAccessToken(): string | null {
    return this.accessToken || localStorage.getItem(STORAGE_TOKEN_KEY);
  }

  public syncProfileFromBackend(): void {
    if (!this.getAccessToken()) {
      return;
    }

    this.apiService.getProfile().subscribe({
      next: (profile: UserProfileDto) => {
        this.currentUser.set(profile);
        this.isLoggedIn.set(true);
      },
      error: (err) => {
        console.error('Failed to sync profile from FastAPI backend:', err);
      },
    });
  }

  public register(payload: {
    name: string;
    email: string;
    password: string;
    activeAllergens: string[];
    customRestrictions?: string[];
  }): Observable<AuthResponseDto> {
    return this.apiService.register(payload).pipe(
      tap((response) => this.applyAuthResponse(response))
    );
  }

  public login(email: string, password: string): Observable<AuthResponseDto> {
    return this.apiService.login({ email, password }).pipe(
      tap((response) => this.applyAuthResponse(response))
    );
  }

  public googleLogin(idToken: string): Observable<AuthResponseDto> {
    return this.apiService.googleLogin(idToken).pipe(
      tap((response) => this.applyAuthResponse(response))
    );
  }

  public changePassword(
    currentPassword: string | null,
    newPassword: string
  ): Observable<MessageResponseDto> {
    return this.apiService.changePassword({ currentPassword, newPassword });
  }

  public forgotPassword(email: string): Observable<ForgotPasswordResponseDto> {
    return this.apiService.forgotPassword(email);
  }

  public resetPassword(
    email: string,
    resetCode: string,
    newPassword: string
  ): Observable<MessageResponseDto> {
    return this.apiService.resetPassword({ email, resetCode, newPassword });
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
    this.accessToken = null;
    this.isLoggedIn.set(false);
    this.currentUser.set(null);
    this.clearStorage();
  }

  private applyAuthResponse(response: AuthResponseDto): void {
    this.accessToken = response.accessToken;
    localStorage.setItem(STORAGE_TOKEN_KEY, response.accessToken);
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(response.user));
    this.isLoggedIn.set(true);
    this.currentUser.set(response.user);
  }

  private clearStorage(): void {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_USER_KEY);
  }
}
