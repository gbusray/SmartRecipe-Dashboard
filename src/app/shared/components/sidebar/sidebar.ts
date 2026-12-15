import { Component, computed, effect, signal, WritableSignal, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router'; 
import { TranslateService, TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../../core/services/auth.service';
import { ChatSessionStateService } from '../../../core/services/chat-session.service';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule, TranslatePipe],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss'
})

export class Sidebar implements OnInit {
  private readonly router = inject(Router);
  public readonly translate = inject(TranslateService);
  private readonly authService = inject(AuthService);
  private readonly chatSessionState = inject(ChatSessionStateService);

  public readonly isLoggedIn = this.authService.isLoggedIn;
  public readonly currentUser = this.authService.currentUser;
  public readonly avatarFailed = signal(false);
  public readonly userInitials = computed(() => {
    const name = this.currentUser()?.name?.trim();
    if (!name) return '';
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  });

  constructor() {
    effect(() => {
      // Reset fallback flag whenever the signed-in user or avatar URL changes
      this.currentUser()?.avatarUrl;
      this.avatarFailed.set(false);
    });
  }

  // Controls the accordion state of the Smart Assistant menu.
  public isChatExpanded: WritableSignal<boolean> = signal(true);
  
  // Manages the off-canvas drawer visibility on mobile viewports.
  public isMobileMenuOpen: WritableSignal<boolean> = signal(false);

  // Live chat session history synced with PostgreSQL.
  public readonly chatHistory = this.chatSessionState.sessions;
  public readonly activeSessionId = this.chatSessionState.activeSessionId;

  // Syncs internal theme state with the DOM documentElement.
  public isDarkMode: WritableSignal<boolean> = signal(false);

  // Tracks the active language for the sidebar UI (defaults to Turkish).
  public currentLang: WritableSignal<string> = signal('tr');

  public ngOnInit(): void {
    // Check initial theme state on load
    this.isDarkMode.set(document.documentElement.classList.contains('dark'));
   
    // Sync initial language state with the translation service
    const activeLang = this.translate.currentLang() || 'tr';
    this.translate.use(activeLang);
    this.currentLang.set(activeLang);

    // Keep sidebar language toggle in sync when language changes elsewhere (e.g., chat auto-detect)
    this.translate.onLangChange.subscribe((event) => {
      this.currentLang.set(event.lang);
    });

    // Fetch live chat history only when authenticated
    if (this.authService.isLoggedIn()) {
      this.chatSessionState.loadSessions();
    }
  }

  // Starts a clean new chat session and navigates to /chat.
  public openNewChat(): void {
    this.chatSessionState.startNewChat();
    this.router.navigate(['/chat']);
    this.closeMobileMenu();
  }

  // Opens an existing chat session from history.
  public openHistoryChat(sessionId: string): void {
    this.chatSessionState.selectSession(sessionId);
    this.router.navigate(['/chat'], { queryParams: { sessionId } });
    this.closeMobileMenu();
  }

  // Toggles the Smart Assistant menu open/closed.
  public toggleChatMenu(): void {
    // Toggle the visual accordion
    this.isChatExpanded.update(val => !val);
    
    /*
    // Automatically route the user to a fresh new chat session
    this.router.navigate(['/chat']);
    
    // Enhance mobile UX by closing the off-canvas drawer automatically
    this.closeMobileMenu();
    */
  }

  // Theme toggle logic for perfect UX.
  public toggleTheme(): void {
    this.isDarkMode.update(mode => !mode);
    if (this.isDarkMode()) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }

  // Toggles the mobile drawer visibility.
  public toggleMobileMenu(): void {
    this.isMobileMenuOpen.update(val => !val);
  }

  // Closes the drawer when a navigation link is clicked or the backdrop is tapped.
  public closeMobileMenu(): void {
    this.isMobileMenuOpen.set(false);
  }

  // Updates the active application language dictionary.
  public toggleLanguage(lang: string): void {
    this.translate.use(lang);
    this.currentLang.set(lang); // Syncs our UI Signal instantly
  }
  
}

