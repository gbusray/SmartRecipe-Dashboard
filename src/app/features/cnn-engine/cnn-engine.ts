import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import {
  ApiService,
  CnnModelComparisonResultDto,
  CnnModelInfoDto,
} from '../../core/services/api.service';

export type CnnArchitectureId =
  | 'resnet50'
  | 'efficientnetb1'
  | 'mobilenetv3'
  | 'densenet121'
  | 'vgg16';

export type CnnModelI18nKey =
  | 'RESNET50'
  | 'EFFICIENTNETB1'
  | 'MOBILENETV3'
  | 'DENSENET121'
  | 'VGG16';

export type ModelColorTone = 'purple' | 'emerald' | 'lime' | 'rose' | 'fuchsia';

export interface CnnBenchmarkModel {
  id: CnnArchitectureId;
  name: string;
  i18nKey: CnnModelI18nKey;
  top1Accuracy: string;
  macroF1: string;
  valLoss: string;
  weightSize: string;
  inferenceSpeed: string;
  tone: ModelColorTone;
  selectable: boolean;
}

const STORAGE_CNN_MODEL_KEY = 'smartrecipe_cnn_model';

@Component({
  selector: 'app-cnn-engine',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './cnn-engine.html',
})
export class CnnEngine implements OnInit {
  private readonly router = inject(Router);
  private readonly apiService = inject(ApiService);
  private readonly translate = inject(TranslateService);

  public readonly selectedModelId: WritableSignal<CnnArchitectureId> = signal('resnet50');

  // Multi-model live comparison test box state
  public readonly testImageSource = signal<string | null>(null);
  public readonly testImageUrlInput = signal<string>('');
  public readonly isComparing = signal<boolean>(false);
  public readonly compareResults = signal<CnnModelComparisonResultDto[]>([]);
  public readonly compareError = signal<string | null>(null);

  public readonly models: WritableSignal<CnnBenchmarkModel[]> = signal([
    {
      id: 'resnet50',
      i18nKey: 'RESNET50',
      name: 'ResNet-50',
      top1Accuracy: '%67.12',
      macroF1: '0.6667',
      valLoss: '1.2570',
      weightSize: '~97.8 MB',
      inferenceSpeed: '5.00 it/s',
      tone: 'purple',
      selectable: true,
    },
    {
      id: 'efficientnetb1',
      i18nKey: 'EFFICIENTNETB1',
      name: 'EfficientNet-B1',
      top1Accuracy: '%66.02',
      macroF1: '0.6536',
      valLoss: '1.3186',
      weightSize: '30.1 MB',
      inferenceSpeed: '5.71 it/s',
      tone: 'emerald',
      selectable: true,
    },
    {
      id: 'mobilenetv3',
      i18nKey: 'MOBILENETV3',
      name: 'MobileNetV3-Large',
      top1Accuracy: '%61.81',
      macroF1: '0.6126',
      valLoss: '1.4563',
      weightSize: '21.1 MB',
      inferenceSpeed: '5.92 it/s',
      tone: 'lime',
      selectable: false,
    },
    {
      id: 'densenet121',
      i18nKey: 'DENSENET121',
      name: 'DenseNet-121',
      top1Accuracy: '%60.25',
      macroF1: '0.5972',
      valLoss: '1.5228',
      weightSize: '~30.8 MB',
      inferenceSpeed: '5.38 it/s',
      tone: 'fuchsia',
      selectable: false,
    },
    {
      id: 'vgg16',
      i18nKey: 'VGG16',
      name: 'VGG-16',
      top1Accuracy: '%48.70',
      macroF1: '0.4803',
      valLoss: '2.1043',
      weightSize: '528.0 MB',
      inferenceSpeed: '4.86 it/s',
      tone: 'rose',
      selectable: false,
    },
  ]);

  public ngOnInit(): void {
    const saved = localStorage.getItem(STORAGE_CNN_MODEL_KEY) as CnnArchitectureId | null;
    if (saved && this.models().some((m) => m.id === saved && m.selectable)) {
      this.selectedModelId.set(saved);
    }

    this.apiService.getCnnModels().subscribe({
      next: (remoteModels: CnnModelInfoDto[]) => {
        const availabilityMap = new Map(remoteModels.map((m) => [m.id, m.available]));
        this.models.update((list) =>
          list.map((item) => ({
            ...item,
            selectable: availabilityMap.get(item.id) ?? item.selectable,
          }))
        );

        const current = this.selectedModelId();
        if (!availabilityMap.get(current)) {
          const firstAvailable = this.models().find((m) => m.selectable);
          if (firstAvailable) {
            this.selectedModelId.set(firstAvailable.id);
            localStorage.setItem(STORAGE_CNN_MODEL_KEY, firstAvailable.id);
          }
        }
      },
      error: () => {
        // Keep local defaults if backend is temporarily unreachable
      },
    });
  }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public onSelectorClick(model: CnnBenchmarkModel): void {
    if (!model.selectable) {
      return;
    }
    this.selectedModelId.set(model.id);
    localStorage.setItem(STORAGE_CNN_MODEL_KEY, model.id);
  }

  public updateUrlInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.testImageUrlInput.set(val);
    if (val.trim().startsWith('http')) {
      this.testImageSource.set(val.trim());
    }
  }

  public onTestPhotoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      this.testImageSource.set(dataUrl);
      this.testImageUrlInput.set('');
      this.compareResults.set([]);
      this.compareError.set(null);
    };
    reader.readAsDataURL(file);
    input.value = '';
  }

  public runMultiModelComparison(): void {
    const source = (this.testImageSource() || this.testImageUrlInput()).trim();
    if (!source || this.isComparing()) return;

    this.isComparing.set(true);
    this.compareError.set(null);
    this.compareResults.set([]);

    this.apiService.compareCnnModels(source, 3).subscribe({
      next: (res) => {
        this.isComparing.set(false);
        this.compareResults.set(res.results || []);
      },
      error: (err) => {
        this.isComparing.set(false);
        this.compareError.set(
          err?.error?.detail || this.translate.instant('CNN_ENGINE.TEST_BOX.ERR_FAILED')
        );
      },
    });
  }

  public formatClassLabel(raw: string): string {
    return (raw || '')
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  public formatConfidencePercent(confidence: number): number {
    return Math.round(confidence * 1000) / 10;
  }
}
