import {
  Component,
  signal,
  computed,
  WritableSignal,
  OnInit,
  effect,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { switchMap } from 'rxjs';
import { MessageInput } from './components/message-input/message-input';
import { MessageList, ChatMessage } from './components/message-list/message-list';
import {
  ActiveRestrictionContextDto,
  ApiService,
  ChatMessageDto,
  ChatTurnResponseDto,
  DietaryRestrictionDto,
} from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ChatSessionStateService } from '../../core/services/chat-session.service';

export type KitchenApplianceMode = 'standard' | 'airfryer' | 'thermomix';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, MessageInput, MessageList, TranslatePipe],
  templateUrl: './chat.html',
  styleUrl: './chat.scss',
})
export class Chat implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly chatSessionState = inject(ChatSessionStateService);

  public messages: WritableSignal<ChatMessage[]> = signal([]);
  public isTyping: WritableSignal<boolean> = signal(false);
  public readonly activeSessionId = this.chatSessionState.activeSessionId;

  public selectedAppliance: WritableSignal<KitchenApplianceMode> = signal('standard');
  public readonly applianceOptions: { value: KitchenApplianceMode; labelKey: string }[] = [
    { value: 'standard', labelKey: 'CHAT.CONTEXT.APPLIANCE_STANDARD' },
    { value: 'airfryer', labelKey: 'CHAT.CONTEXT.APPLIANCE_AIRFRYER' },
    { value: 'thermomix', labelKey: 'CHAT.CONTEXT.APPLIANCE_THERMOMIX' },
  ];

  // Dictionary keys for quick-start suggestion pills.
  public suggestionKeys: string[] = [
    'CHAT.SUGGESTIONS.BREAKFAST',
    'CHAT.SUGGESTIONS.APPLES',
    'CHAT.SUGGESTIONS.VEGAN_DINNER',
  ];

  public activePrefill = signal<string>('');
  public isMobileProfileExpanded = signal<boolean>(false);
  public hiddenRecipeContext = signal<{ id: string; type: string } | null>(null);
  public savingMessageId = signal<string | null>(null);
  public savedMessageIds = signal<Set<string>>(new Set());
  public saveFeedbackError = signal<string | null>(null);

  private readonly activeTargetRecipeId = signal<string | null>(null);
  private readonly activeTargetRecipeImageUrl = signal<string | null>(null);
  private readonly restrictionCatalog = signal<Record<string, DietaryRestrictionDto>>({});
  private readonly activeLangSignal = signal<'tr' | 'en'>('tr');

  // Authoritative active restrictions enriched with localized labels & custom_... DB descriptions
  public readonly activeRestrictions = computed<ActiveRestrictionContextDto[]>(() => {
    // Subscribe to language signal so badges re-translate immediately on EN <-> TR switch
    this.activeLangSignal();
    const user = this.authService.currentUser();
    const catalog = this.restrictionCatalog();
    if (!user?.activeAllergens?.length) {
      return [];
    }

    return user.activeAllergens.map((rawCode) => {
      const code = rawCode.trim();
      const catalogItem = catalog[code];
      const isCustom = code.startsWith('custom_');

      if (isCustom) {
        const label =
          catalogItem?.description?.trim() ||
          code.replace(/^custom_/, '').replace(/_/g, ' ');
        return {
          code,
          label,
          isCustom: true,
          description: catalogItem?.description ?? label,
        };
      }

      const i18nKey = catalogItem?.i18nKey || `ALLERGENS.${code.toUpperCase()}`;
      const translated = this.translate.instant(i18nKey);
      const label =
        translated && translated !== i18nKey
          ? translated
          : catalogItem?.description || code.replace(/_/g, ' ');

      return {
        code,
        label,
        isCustom: false,
        description: catalogItem?.description ?? null,
      };
    });
  });

  constructor() {
    // Reset message list when user starts a new chat from the sidebar
    effect(() => {
      const sessionId = this.activeSessionId();
      if (!sessionId) {
        this.messages.set([]);
        this.savedMessageIds.set(new Set());
        this.activeTargetRecipeId.set(null);
        this.activeTargetRecipeImageUrl.set(null);
      }
    });
  }

  public ngOnInit(): void {
    this.activeLangSignal.set(this.getActiveLanguage());
    this.translate.onLangChange.subscribe(() => {
      this.activeLangSignal.set(this.getActiveLanguage());
    });

    // Ensure profile and restriction metadata (including custom_... labels) are fresh
    this.authService.syncProfileFromBackend();
    this.loadRestrictionCatalog();

    // Listen for incoming dashboard/recipe-detail adaptation requests
    this.route.queryParams.subscribe((params) => {
      const sessionId = params['sessionId'];
      const recipeId = params['recipeId'];
      const recipeType = params['recipeType'];
      const autoPromptKey = params['autoPromptKey'];

      if (sessionId) {
        this.loadSessionMessages(sessionId);
      }

      if (recipeId && autoPromptKey) {
        this.hiddenRecipeContext.set({ id: recipeId, type: recipeType || 'classic' });
        this.loadTargetRecipeImage(recipeId, recipeType);

        const recipeName = this.translate.instant(autoPromptKey);
        const friendlyPrompt =
          this.getActiveLanguage() === 'tr'
            ? `Lütfen "${recipeName}" tarifini diyet profilime uygun hale getir. Ek olarak...`
            : `Please adapt "${recipeName}" to be safe for my active dietary profile. I also want to...`;

        this.activePrefill.set(friendlyPrompt);
      }
    });
  }

  public setAppliance(mode: KitchenApplianceMode): void {
    this.selectedAppliance.set(mode);
  }

  public toggleMobileProfile(): void {
    this.isMobileProfileExpanded.update((v) => !v);
  }

  public goToProfile(): void {
    this.router.navigate(['/profile']);
  }

  private getActiveLanguage(): 'tr' | 'en' {
    const raw = (this.translate.currentLang() || 'tr').toLowerCase();
    return raw.startsWith('en') ? 'en' : 'tr';
  }

  private isTurkishMessage(text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;

    // 1. Any Turkish-specific diacritic immediately confirms Turkish
    if (/[çğıİöşüÇĞÖŞÜ]/.test(trimmed)) {
      return true;
    }

    // 2. Fallback for ASCII-only Turkish messages (e.g. "glutensiz tuzlu krep tarifi ver")
    const trKeywords = new Set([
      'tarif', 'tarifi', 'tarifini', 'yemek', 'lutfen', 'bana', 'benim',
      'uyarla', 'uygun', 'guvenli', 'glutensiz', 'sutsuz', 'tuzlu', 'tatli',
      'kahvalti', 'aksam', 'ogle', 'krep', 'borek', 'pogaca', 'kofte', 'corba',
      'nasil', 'yapilir', 'yapabilirim', 'istiyorum', 'oner', 'onerir',
      'malzeme', 'malzemeler', 'yerine', 'icin', 'olsun', 'ekle', 'cikar',
      'azalt', 'alerji', 'diyet', 'profil', 'profilime', 'merhaba', 'selam',
      'tesekkur', 'tesekkurler', 'evet', 'hayir', 'veya', 'bardak', 'kasik',
      'seker', 'sekersiz', 'yumurta', 'peynir', 'domates', 'nane', 'tarcin',
      'firin', 'pisirme', 'pisir', 'soda', 'maden', 'suyu', 'kivam',
    ]);
    const enKeywords = new Set([
      'the', 'please', 'recipe', 'adapt', 'safe', 'without', 'instead',
      'make', 'give', 'suggest', 'ingredients', 'steps', 'breakfast',
      'dinner', 'lunch', 'milk', 'flour', 'sugar', 'cheese', 'meatballs',
    ]);

    const tokens = trimmed.toLowerCase().match(/[a-z]+/g) || [];
    let trHits = 0;
    let enHits = 0;
    for (const token of tokens) {
      if (trKeywords.has(token)) trHits++;
      if (enKeywords.has(token)) enHits++;
    }

    return trHits >= 2 || (trHits >= 1 && enHits === 0);
  }

  private loadRestrictionCatalog(): void {
    this.apiService.getDietaryRestrictions().subscribe({
      next: (items) => {
        const lookup: Record<string, DietaryRestrictionDto> = {};
        for (const item of items) {
          lookup[item.code] = item;
        }
        this.restrictionCatalog.set(lookup);
      },
      error: (err) => {
        console.error('Failed to load dietary restriction metadata:', err);
      },
    });
  }

  private mapDtoToChatMessage(dto: ChatMessageDto): ChatMessage {
    return {
      id: dto.id,
      sender: dto.sender,
      text: dto.messageText,
      imageUrl: dto.imageUrl ?? undefined,
      cnnMetadata: dto.cnnMetadata ?? null,
      adaptationData: dto.adaptationData ?? null,
    };
  }

  private loadTargetRecipeImage(recipeId: string, recipeType?: string): void {
    this.activeTargetRecipeId.set(recipeId);
    if (recipeType === 'saved') {
      this.apiService.getSavedRecipeDetail(recipeId).subscribe({
        next: (saved) => this.activeTargetRecipeImageUrl.set(saved.imageUrl || null),
        error: () => this.activeTargetRecipeImageUrl.set(null),
      });
      return;
    }

    this.apiService.getRecipeDetail(recipeId).subscribe({
      next: (rec) => this.activeTargetRecipeImageUrl.set(rec.imageUrl || null),
      error: () => this.activeTargetRecipeImageUrl.set(null),
    });
  }

  private loadSessionMessages(sessionId: string): void {
    this.chatSessionState.selectSession(sessionId);
    this.apiService.getChatSessionDetail(sessionId).subscribe({
      next: (detail) => {
        const mapped = detail.messages.map((m) => this.mapDtoToChatMessage(m));
        this.messages.set(mapped);
        if (detail.targetRecipeId) {
          this.loadTargetRecipeImage(detail.targetRecipeId);
        } else {
          this.activeTargetRecipeId.set(null);
          this.activeTargetRecipeImageUrl.set(null);
        }
      },
      error: (err) => {
        console.error('Failed to load session messages:', err);
        if (err?.status === 404) {
          this.chatSessionState.loadSessions();
          this.chatSessionState.startNewChat();
          this.messages.set([]);
        }
      },
    });
  }

  private applyTurnResponse(turn: ChatTurnResponseDto): void {
    this.isTyping.set(false);
    const persistedUser = this.mapDtoToChatMessage(turn.userMessage);
    const persistedAi = turn.aiMessage ? this.mapDtoToChatMessage(turn.aiMessage) : null;

    this.messages.update((msgs) => {
      const next = [...msgs];
      // Replace the optimistic trailing user bubble with the persisted DTO
      const lastIdx = next.length - 1;
      if (lastIdx >= 0 && next[lastIdx].sender === 'user' && !next[lastIdx].id) {
        next[lastIdx] = persistedUser;
      } else {
        next.push(persistedUser);
      }

      if (persistedAi) {
        next.push(persistedAi);
      }
      return next;
    });
  }

  public handleSendMessage(payload: { text: string; imageUrl: string | null }): void {
    if (!payload.text && !payload.imageUrl) return;
    if (this.isTyping()) return;

    this.saveFeedbackError.set(null);

    const context = this.hiddenRecipeContext();
    const hiddenContextPayload = context
      ? { recipeId: context.id, recipeType: context.type }
      : null;
    if (context) {
      this.hiddenRecipeContext.set(null);
    }

    // Auto-switch system language to Turkish if the user writes in Turkish
    const isTurkish = this.isTurkishMessage(payload.text);
    if (isTurkish && this.getActiveLanguage() !== 'tr') {
      this.translate.use('tr');
      this.activeLangSignal.set('tr');
    }

    const activeLang: 'tr' | 'en' = isTurkish ? 'tr' : this.getActiveLanguage();
    const restrictionHints = this.activeRestrictions();
    const selectedCnnModel = localStorage.getItem('smartrecipe_cnn_model') || 'efficientnetb1';
    const preferences = {
      appliance: this.selectedAppliance(),
      cnnModel: selectedCnnModel,
    };

    // Show user message immediately in the UI
    this.messages.update((msgs) => [
      ...msgs,
      { sender: 'user', text: payload.text, imageUrl: payload.imageUrl || undefined },
    ]);

    this.isTyping.set(true);

    const existingSessionId = this.activeSessionId();
    const sessionTitle =
      payload.text.trim().slice(0, 48) ||
      (activeLang === 'tr' ? 'Yeni Sohbet' : 'New Chat');

    const messagePayload = {
      sender: 'user' as const,
      messageText: payload.text,
      language: activeLang,
      imageUrl: payload.imageUrl,
      hiddenContext: hiddenContextPayload,
      activeRestrictions: restrictionHints,
      preferences,
    };

    if (!existingSessionId) {
      this.apiService
        .createChatSession(sessionTitle, context?.id)
        .pipe(
          switchMap((createdSession) => {
            this.chatSessionState.upsertSession(createdSession);
            this.chatSessionState.selectSession(createdSession.id);
            return this.apiService.addChatMessage(createdSession.id, messagePayload);
          })
        )
        .subscribe({
          next: (turn) => this.applyTurnResponse(turn),
          error: (err) => this.handleSendError(err),
        });
      return;
    }

    this.apiService
      .addChatMessage(existingSessionId, messagePayload)
      .subscribe({
        next: (turn) => this.applyTurnResponse(turn),
        error: (err) => this.handleSendError(err),
      });
  }

  public handleFollowUp(promptText: string): void {
    if (!promptText.trim() || this.isTyping()) return;
    this.handleSendMessage({ text: promptText.trim(), imageUrl: null });
  }

  private resolveBestSaveImage(msg: ChatMessage): string {
    if (msg.imageUrl) {
      return msg.imageUrl;
    }

    // Look backwards from this AI message for the user's uploaded meal photo in the conversation
    const allMsgs = this.messages();
    const aiIdx = allMsgs.indexOf(msg);
    const startIdx = aiIdx >= 0 ? aiIdx - 1 : allMsgs.length - 1;
    for (let i = startIdx; i >= 0; i--) {
      if (allMsgs[i].imageUrl) {
        return allMsgs[i].imageUrl!;
      }
    }

    // Fall back to the catalog/source recipe image if this chat adapted a known recipe
    const targetImg = this.activeTargetRecipeImageUrl();
    if (targetImg) {
      return targetImg;
    }

    // Neutral placeholder image when neither user photo nor source recipe image exists
    return 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQIEA7FGbtNMr7U3FCgs6k34vmoZ47suwlW_sDDt2cIK5NlZp-RgqLb-AU&s=10';
  }

  public handleSaveAdaptedRecipe(msg: ChatMessage): void {
    const adapted = msg.adaptationData?.adaptedRecipe;
    if (!adapted) return;

    const msgKey = msg.id || `msg-${this.messages().indexOf(msg)}`;
    if (this.savingMessageId() === msgKey || this.savedMessageIds().has(msgKey)) {
      return;
    }

    this.savingMessageId.set(msgKey);
    this.saveFeedbackError.set(null);

    const appliedCodes = (msg.adaptationData?.appliedRestrictions || []).map((r) => r.code);
    const tagKeys = appliedCodes
      .filter((c) => !c.startsWith('custom_'))
      .slice(0, 3)
      .map((c) => `ALLERGENS.${c.toUpperCase()}`);

    const coverImageUrl = this.resolveBestSaveImage(msg);

    this.apiService
      .saveAdaptedRecipe({
        sourceRecipeId: this.activeTargetRecipeId(),
        title: adapted.title,
        imageUrl: coverImageUrl,
        tagKeys,
        adaptedRecipeJson: {
          servings: adapted.servings,
          prep_time_min: adapted.prepTimeMin,
          ingredients: adapted.ingredients,
          steps: adapted.steps,
          standard_steps: adapted.standardSteps ?? [],
          appliance_tips: adapted.applianceTips,
          safety_notes: adapted.safetyNotes,
        },
        appliedRestrictions: appliedCodes,
      })
      .subscribe({
        next: () => {
          this.savingMessageId.set(null);
          this.savedMessageIds.update((prev) => {
            const next = new Set(prev);
            next.add(msgKey);
            return next;
          });
        },
        error: (err) => {
          console.error('Failed to save adapted recipe:', err);
          this.savingMessageId.set(null);
          this.saveFeedbackError.set(this.translate.instant('CHAT.ADAPTATION.SAVE_ERROR'));
          setTimeout(() => this.saveFeedbackError.set(null), 4000);
        },
      });
  }

  private handleSendError(err: unknown): void {
    console.error('Failed to send chat message to backend:', err);
    this.isTyping.set(false);
    const fallbackAi = this.translate.instant('CHAT.ADAPTATION.ERROR_FALLBACK');
    this.messages.update((msgs) => [...msgs, { sender: 'ai', text: fallbackAi }]);
  }

  // Resolves the active translation string and pre-fills the input box instead of auto-sending.
  public sendSuggestion(key: string): void {
    const translatedText = this.translate.instant(key);
    this.activePrefill.set(translatedText);
  }
}
