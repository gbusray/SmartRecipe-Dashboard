import { Injectable, effect, signal, WritableSignal, inject } from '@angular/core';
import { ApiService, ChatSessionDto } from './api.service';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class ChatSessionStateService {
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);

  public readonly sessions: WritableSignal<ChatSessionDto[]> = signal([]);
  public readonly activeSessionId: WritableSignal<string | null> = signal(null);

  private lastLoadedUserId: string | null = null;

  constructor() {
    // Automatically isolate & reload chat history whenever the authenticated user changes
    effect(() => {
      const user = this.authService.currentUser();
      const loggedIn = this.authService.isLoggedIn();

      if (!loggedIn || !user) {
        this.lastLoadedUserId = null;
        this.sessions.set([]);
        this.activeSessionId.set(null);
        return;
      }

      if (this.lastLoadedUserId !== user.id) {
        this.lastLoadedUserId = user.id;
        this.sessions.set([]);
        this.activeSessionId.set(null);
        this.loadSessions();
      }
    });
  }

  public loadSessions(): void {
    if (!this.authService.isLoggedIn() || !this.authService.getAccessToken()) {
      this.sessions.set([]);
      this.activeSessionId.set(null);
      return;
    }

    this.apiService.getChatSessions().subscribe({
      next: (list) => {
        this.sessions.set(list);

        // Clear active selection if the current session was pruned or belongs to another user
        const currentActiveId = this.activeSessionId();
        if (currentActiveId && !list.some((item) => item.id === currentActiveId)) {
          this.activeSessionId.set(null);
        }
      },
      error: (err) => {
        console.error('Failed to load chat sessions:', err);
      },
    });
  }

  public startNewChat(): void {
    this.activeSessionId.set(null);
  }

  public selectSession(sessionId: string): void {
    this.activeSessionId.set(sessionId);
  }

  public upsertSession(session: ChatSessionDto): void {
    this.sessions.update((current) => {
      const filtered = current.filter((item) => item.id !== session.id);
      return [session, ...filtered];
    });
    this.activeSessionId.set(session.id);
    this.loadSessions();
  }
}
