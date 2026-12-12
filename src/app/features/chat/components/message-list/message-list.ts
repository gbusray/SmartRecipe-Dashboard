import {
  Component,
  Input,
  Output,
  EventEmitter,
  ViewChild,
  ElementRef,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslatePipe } from '@ngx-translate/core';
import { MarkdownPipe } from '../../../../shared/pipes/markdown.pipe';
import {
  CnnPredictionMetadataDto,
  RecipeAdaptationPayloadDto,
} from '../../../../core/services/api.service';

export interface ChatMessage {
  id?: string;
  sender: 'user' | 'ai';
  text: string;
  imageUrl?: string;
  cnnMetadata?: CnnPredictionMetadataDto | null;
  adaptationData?: RecipeAdaptationPayloadDto | null;
}

@Component({
  selector: 'app-message-list',
  standalone: true,
  imports: [CommonModule, MarkdownPipe, TranslatePipe],
  templateUrl: './message-list.html',
  styleUrl: './message-list.scss',
})
export class MessageList implements OnChanges, OnDestroy {
  @Input() messages: ChatMessage[] = [];
  @Input() isTyping: boolean = false;
  @Input() savingMessageId: string | null = null;
  @Input() savedMessageIds: ReadonlySet<string> = new Set();

  @Output() followUpClick = new EventEmitter<string>();
  @Output() saveRecipeClick = new EventEmitter<ChatMessage>();

  @ViewChild('scrollContainer') private scrollContainer?: ElementRef<HTMLDivElement>;

  public readonly loadingStageKeys: readonly string[] = [
    'CHAT.LOADING_STAGES.STAGE_1',
    'CHAT.LOADING_STAGES.STAGE_2',
    'CHAT.LOADING_STAGES.STAGE_3',
    'CHAT.LOADING_STAGES.STAGE_4',
  ];

  // Signal-based index so zoneless Angular change detection updates DOM on every interval tick
  public readonly loadingStageIndex = signal<number>(0);

  private loadingTimerId: ReturnType<typeof setInterval> | null = null;
  private readonly stageIntervalMs = 4000;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isTyping']) {
      if (this.isTyping) {
        this.startLoadingStages();
      } else {
        this.clearLoadingTimer();
      }
    }

    if (changes['messages'] || changes['isTyping']) {
      this.scrollToBottom();
    }
  }

  ngOnDestroy(): void {
    this.clearLoadingTimer();
  }

  public get activeLoadingStageKey(): string {
    return this.loadingStageKeys[this.loadingStageIndex()] ?? this.loadingStageKeys[0];
  }

  public formatDishName(rawClass?: string): string {
    if (!rawClass) return '';
    return rawClass
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  public formatConfidence(confidence?: number): number {
    if (typeof confidence !== 'number') return 0;
    return Math.round(confidence * 100);
  }

  public getMessageKey(msg: ChatMessage, index: number): string {
    return msg.id || `msg-${index}`;
  }

  public isSaving(msg: ChatMessage, index: number): boolean {
    return this.savingMessageId === this.getMessageKey(msg, index);
  }

  public isSaved(msg: ChatMessage, index: number): boolean {
    return this.savedMessageIds.has(this.getMessageKey(msg, index));
  }

  public onFollowUp(prompt: string): void {
    this.followUpClick.emit(prompt);
  }

  public onSaveRecipe(msg: ChatMessage): void {
    this.saveRecipeClick.emit(msg);
  }

  private startLoadingStages(): void {
    this.clearLoadingTimer();
    this.loadingStageIndex.set(0);

    this.loadingTimerId = setInterval(() => {
      this.loadingStageIndex.update((current) =>
        current < this.loadingStageKeys.length - 1 ? current + 1 : current
      );
    }, this.stageIntervalMs);
  }

  private clearLoadingTimer(): void {
    if (this.loadingTimerId !== null) {
      clearInterval(this.loadingTimerId);
      this.loadingTimerId = null;
    }
    this.loadingStageIndex.set(0);
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      if (this.scrollContainer) {
        const el = this.scrollContainer.nativeElement;
        el.scrollTop = el.scrollHeight;
      }
    }, 0);
  }
}
