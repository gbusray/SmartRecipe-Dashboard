import { Component, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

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

@Component({
  selector: 'app-cnn-engine',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './cnn-engine.html',
})

export class CnnEngine {
  // Active model selection stays locked until external training & backend wiring complete
  public readonly isSelectorLocked: WritableSignal<boolean> = signal(true);
  public readonly selectedModelId: WritableSignal<CnnArchitectureId | null> = signal(null);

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
      selectable: false,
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
      selectable: false,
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

  constructor(private readonly router: Router) { }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public onSelectorClick(model: CnnBenchmarkModel): void {
    // Intentionally passive while training & checkpoint integration are pending
    if (this.isSelectorLocked() || !model.selectable) {
      return;
    }
    this.selectedModelId.set(model.id);
  }
}