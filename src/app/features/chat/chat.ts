import { Component, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MessageInput } from './components/message-input/message-input';
import { MessageList, ChatMessage } from './components/message-list/message-list';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, MessageInput, MessageList, TranslatePipe],
  templateUrl: './chat.html',
  styleUrl: './chat.scss'  
})

export class Chat implements OnInit {
  public messages: WritableSignal<ChatMessage[]> = signal([]);
  public isTyping: WritableSignal<boolean> = signal(false);

  // Dictionary keys for quick-start suggestion pills.
  public suggestionKeys: string[] = [
    'CHAT.SUGGESTIONS.BREAKFAST',
    'CHAT.SUGGESTIONS.APPLES',
    'CHAT.SUGGESTIONS.VEGAN_DINNER'
  ];
  
  public activePrefill = signal<string>('');
  public hiddenRecipeContext = signal<{id: string, type: string} | null>(null);
  
  constructor(
    private translate: TranslateService,
    private route: ActivatedRoute
  ) {}

  public ngOnInit(): void {
    // Listen for incoming dashboard adaptation requests
    this.route.queryParams.subscribe(params => {
      const recipeId = params['recipeId'];
      const recipeType = params['recipeType'];
      const autoPromptKey = params['autoPromptKey'];

      if (recipeId && autoPromptKey) {
       // 1. Store the DB ID invisibly so the user doesn't accidentally delete it while typing
        this.hiddenRecipeContext.set({ id: recipeId, type: recipeType });

        // 2. Create a friendly, editable pre-filled message for the text box based on current language
        const recipeName = this.translate.instant(autoPromptKey);
        const friendlyPrompt = this.translate.currentLang() === 'tr'
          ? `Lütfen "${recipeName}" tarifini diyet profilime uygun hale getir. Ek olarak...`
          : `Please adapt "${recipeName}" to be safe for my active dietary profile. I also want to...`;

        this.activePrefill.set(friendlyPrompt);
      }
    });
  }

  public handleSendMessage(payload: {text: string, imageUrl: string | null}): void {
    if (!payload.text && !payload.imageUrl) return;

    let finalPayloadText = payload.text;

    // Secretly append the DB ID to the backend payload!
    const context = this.hiddenRecipeContext();
    if (context) {
      finalPayloadText += `\n\n[SYSTEM CONTEXT - TARGET DB ID: ${context.id}, TABLE: ${context.type}]`;
      this.hiddenRecipeContext.set(null); // Clear it instantly so it only applies to this specific first message
    }

    // We only show the user their clean, friendly message in the UI bubble
    this.messages.update(msgs => [
      ...msgs,
      { sender: 'user', text: payload.text, imageUrl: payload.imageUrl || undefined }
    ]);
    
    // Trigger typing animation
    this.isTyping.set(true);

    // Simulating AI processing delay
    setTimeout(() => {
      this.isTyping.set(false);
      const aiResponse = this.translate.instant('CHAT.MOCK_AI_RESPONSE');
      this.messages.update(msgs => [
        ...msgs,
        { sender: 'ai', text: aiResponse }
      ]);
    }, 1500);
  }

  // Resolves the active translation string and pre-fills the input box instead of auto-sending.
  public sendSuggestion(key: string): void {
    const translatedText = this.translate.instant(key);
    
    // Simply drop the translated text into our pre-fill signal!
    this.activePrefill.set(translatedText);
  }
  
}