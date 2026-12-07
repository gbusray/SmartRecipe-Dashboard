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

export type ModelColorTone = 'purple' | 'emerald' | 'lime' | 'rose' | 'fuchsia';

export interface CnnBenchmarkModel {
  id: CnnArchitectureId;
  name: string;
  paradigm: string;
  top1Accuracy: string;
  macroF1: string;
  valLoss: string;
  weightSize: string;
  inferenceSpeed: string;
  summary: string;
  suitabilityNote: string;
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

  public readonly benchmarkInfo = {
    dataset: 'Food-101 (101 classes, 25,250 validation samples)',
    protocol: '10 epochs • Frozen Backbone (Feature Extractor) • Adam (lr=0.001) • CrossEntropyLoss',
  };

  public readonly models: WritableSignal<CnnBenchmarkModel[]> = signal([
    {
      id: 'resnet50',
      name: 'ResNet-50',
      paradigm: 'Residual / Skip Connection',
      top1Accuracy: '%67.12',
      macroF1: '0.6667',
      valLoss: '1.2570',
      weightSize: '~97.8 MB',
      inferenceSpeed: '5.00 it/s',
      summary: 'En yüksek doğruluk ve homojen F1 dengesiyle benchmark lideri.',
      suitabilityNote: 'Doğruluk lideri • Cloud API adayı',
      tone: 'purple',
      selectable: false,
    },
    {
      id: 'efficientnetb1',
      name: 'EfficientNet-B1',
      paradigm: 'Compound Scaling',
      top1Accuracy: '%66.02',
      macroF1: '0.6536',
      valLoss: '1.3186',
      weightSize: '30.1 MB',
      inferenceSpeed: '5.71 it/s',
      summary: 'ResNet-50’ye yakın doğrulukla çok daha düşük boyut ve yüksek hız.',
      suitabilityNote: 'Mühendislik dengesi • Fine-tuning adayı',
      tone: 'emerald',
      selectable: false,
    },
    {
      id: 'mobilenetv3',
      name: 'MobileNetV3-Large',
      paradigm: 'Depthwise Separable Conv + SE',
      top1Accuracy: '%61.81',
      macroF1: '0.6126',
      valLoss: '1.4563',
      weightSize: '21.1 MB',
      inferenceSpeed: '5.92 it/s',
      summary: 'En hafif ağırlık boyutu ve en yüksek çıkarım hızı ile mobil/edge dostu.',
      suitabilityNote: 'Hızlı / düşük gecikme adayı',
      tone: 'lime',
      selectable: false,
    },
    {
      id: 'densenet121',
      name: 'DenseNet-121',
      paradigm: 'Dense Feature Reuse',
      top1Accuracy: '%60.25',
      macroF1: '0.5972',
      valLoss: '1.5228',
      weightSize: '~30.8 MB',
      inferenceSpeed: '5.38 it/s',
      summary: 'Yoğun özellik tekrarı sunar; frozen katmanlarda recall dengesi sınırlı kaldı.',
      suitabilityNote: 'Özellik-odaklı kıyas modeli',
      tone: 'fuchsia',
      selectable: false,
    },
    {
      id: 'vgg16',
      name: 'VGG-16',
      paradigm: 'Plain CNN (No Skip Connections)',
      top1Accuracy: '%48.70',
      macroF1: '0.4803',
      valLoss: '2.1043',
      weightSize: '528.0 MB',
      inferenceSpeed: '4.86 it/s',
      summary: 'Yüksek parametre yükü ve artık bağlantı eksikliği nedeniyle geride kaldı.',
      suitabilityNote: 'Klasik literatür referansı',
      tone: 'rose',
      selectable: false,
    },
  ]);

  constructor(private readonly router: Router) {}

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