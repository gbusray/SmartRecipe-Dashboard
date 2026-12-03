import { Component, signal, WritableSignal, OnInit, effect, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { MessageInput } from './components/message-input/message-input';
import { MessageList, ChatMessage } from './components/message-list/message-list';
import { ApiService, ChatMessageDto } from '../../core/services/api.service';
import { ChatSessionStateService } from '../../core/services/chat-session.service';

export interface CnnPredictionMetadata {
  predictedClass?: string;
  confidence?: number;
  topPredictions?: { label: string; confidence: number }[];
  model?: string;
}

export interface ExtendedChatMessage extends ChatMessage {
  cnnMetadata?: CnnPredictionMetadata | null;
}

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, MessageInput, MessageList, TranslatePipe],
  templateUrl: './chat.html',
  styleUrl: './chat.scss'  
})

export class Chat implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly chatSessionState = inject(ChatSessionStateService);
  
  public messages: WritableSignal<ExtendedChatMessage[]> = signal([]);
  public isTyping: WritableSignal<boolean> = signal(false);
  public readonly activeSessionId = this.chatSessionState.activeSessionId;

  // Dictionary keys for quick-start suggestion pills.
  public suggestionKeys: string[] = [
    'CHAT.SUGGESTIONS.BREAKFAST',
    'CHAT.SUGGESTIONS.APPLES',
    'CHAT.SUGGESTIONS.VEGAN_DINNER'
  ];
  
  public activePrefill = signal<string>('');
  public hiddenRecipeContext = signal<{id: string, type: string} | null>(null);

  constructor() {
    // Reset message list when user starts a new chat from the sidebar
    effect(() => {
      const sessionId = this.activeSessionId();
      if (!sessionId) {
        this.messages.set([]);
      }
    });
  }

  public ngOnInit(): void {
    // Listen for incoming dashboard adaptation requests
    this.route.queryParams.subscribe((params) => {
      const sessionId = params['sessionId'];
      const recipeId = params['recipeId'];
      const recipeType = params['recipeType'];
      const autoPromptKey = params['autoPromptKey'];

      if (sessionId) {
        this.loadSessionMessages(sessionId);
      }

      if (recipeId && autoPromptKey) {
       // Store the DB ID invisibly so the user doesn't accidentally delete it while typing
        this.hiddenRecipeContext.set({ id: recipeId, type: recipeType });

        // Create a friendly, editable pre-filled message for the text box based on current language
        const recipeName = this.translate.instant(autoPromptKey);
        const friendlyPrompt = this.translate.currentLang() === 'tr'
          ? `Lütfen "${recipeName}" tarifini diyet profilime uygun hale getir. Ek olarak...`
          : `Please adapt "${recipeName}" to be safe for my active dietary profile. I also want to...`;

        this.activePrefill.set(friendlyPrompt);
      }
    });
  }

  private mapDtoToChatMessage(dto: ChatMessageDto): ExtendedChatMessage {
    const rawMeta = (dto as unknown as { cnnMetadata?: CnnPredictionMetadata | null }).cnnMetadata;
    return {
      sender: dto.sender,
      text: dto.messageText,
      imageUrl: dto.imageUrl ?? undefined,
      cnnMetadata: rawMeta ?? null
    };
  }

  private loadSessionMessages(sessionId: string): void {
    this.chatSessionState.selectSession(sessionId);
    this.apiService.getChatSessionDetail(sessionId).subscribe({
      next: (detail) => {
        const mapped = detail.messages.map((m) => this.mapDtoToChatMessage(m));
        this.messages.set(mapped);
      },
      error: (err) => {
        console.error('Failed to load session messages:', err);
        if (err?.status === 404) {
          // Session was pruned due to per-user limit; refresh history and open clean chat
          this.chatSessionState.loadSessions();
          this.chatSessionState.startNewChat();
          this.messages.set([]);
        }
      },
    });
  }

  private syncMessagesFromBackend(sessionId: string): void {
    this.apiService.getChatSessionDetail(sessionId).subscribe({
      next: (detail) => {
        this.isTyping.set(false);
        const mapped = detail.messages.map((m) => this.mapDtoToChatMessage(m));
        this.messages.set(mapped);
      },
      error: (err) => this.handleSendError(err),
    });
  }

  public handleSendMessage(payload: {text: string, imageUrl: string | null}): void {
    if (!payload.text && !payload.imageUrl) return;

    // Secretly append the DB ID to the backend payload!
    const context = this.hiddenRecipeContext();
    const hiddenContextPayload = context ? { id: context.id, type: context.type } : null;
    if (context) {
      // Clear immediately so hidden context applies only to this first message
      this.hiddenRecipeContext.set(null);
    }

    // Show clean user message immediately in the UI
    this.messages.update(msgs => [
      ...msgs,
      { sender: 'user', text: payload.text, imageUrl: payload.imageUrl || undefined }
    ]);
    
    // Trigger typing animation
    this.isTyping.set(true);

    const existingSessionId = this.activeSessionId();
    const sessionTitle =
      payload.text.trim().slice(0, 48) ||
      (this.translate.currentLang() === 'tr' ? 'Yeni Sohbet' : 'New Chat');

    if (!existingSessionId) {
      let createdSessionId = '';
      this.apiService
        .createChatSession(sessionTitle, context?.id)
        .pipe(
          switchMap((createdSession) => {
            createdSessionId = createdSession.id;
            // Update sidebar history immediately with the newly created session
            this.chatSessionState.upsertSession(createdSession);
            this.chatSessionState.selectSession(createdSession.id);
            return this.apiService.addChatMessage(createdSession.id, {
              sender: 'user',
              messageText: payload.text,
              imageUrl: payload.imageUrl,
              hiddenContext: hiddenContextPayload,
            });
          })
        )
        .subscribe({
          next: () => this.syncMessagesFromBackend(createdSessionId),
          error: (err) => this.handleSendError(err),
        });
      return;
    }

    this.apiService
      .addChatMessage(existingSessionId, {
        sender: 'user',
        messageText: payload.text,
        imageUrl: payload.imageUrl,
        hiddenContext: hiddenContextPayload,
      })
      .subscribe({
        next: () => this.syncMessagesFromBackend(existingSessionId),
        error: (err) => this.handleSendError(err),
      });
  }


  private handleSendError(err: unknown): void {
    console.error('Failed to send chat message to backend:', err);
    this.isTyping.set(false);
    const fallbackAi = this.translate.instant('CHAT.MOCK_AI_RESPONSE');
    this.messages.update((msgs) => [...msgs, { sender: 'ai', text: fallbackAi }]);
  }


  // Resolves the active translation string and pre-fills the input box instead of auto-sending.
  public sendSuggestion(key: string): void {
    const translatedText = this.translate.instant(key);
    this.activePrefill.set(translatedText);
  }
  
}