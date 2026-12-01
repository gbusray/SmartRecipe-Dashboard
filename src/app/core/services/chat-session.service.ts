import { Injectable, signal, WritableSignal, inject } from '@angular/core';
import { ApiService, ChatSessionDto } from './api.service';

@Injectable({
  providedIn: 'root',
})
export class ChatSessionStateService {
  private readonly apiService = inject(ApiService);

  public readonly sessions: WritableSignal<ChatSessionDto[]> = signal([]);
  public readonly activeSessionId: WritableSignal<string | null> = signal(null);

  public loadSessions(): void {
    this.apiService.getChatSessions().subscribe({
      next: (list) => {
        this.sessions.set(list);

        // Clear active selection if the current session was pruned or deleted on backend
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
    // Clear active session so Chat opens in a clean new-chat state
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

    // Re-sync with backend so pruned oldest sessions disappear from the UI list
    this.loadSessions();
  }
}