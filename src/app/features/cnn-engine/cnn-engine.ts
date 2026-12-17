import { Component, computed, inject, OnInit, signal, WritableSignal } from '@angular/core';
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
  top1Accuracy10Ep: string;
  macroF110Ep: string;
  valLoss10Ep: string;
  valAcc70Ep: string;
  trainAcc70Ep: string;
  valLoss70Ep: string;
  weightSize: string;
  tone: ModelColorTone;
  selectable: boolean;
}

const STORAGE_CNN_MODEL_KEY = 'smartrecipe_cnn_model';

const FOOD_101_TR_LABELS: Record<string, string> = {
  apple_pie: 'Elmalı Turta',
  baby_back_ribs: 'Fırında Kaburga',
  baklava: 'Baklava',
  beef_carpaccio: 'Dana Carpaccio',
  beef_tartare: 'Dana Tartar',
  beet_salad: 'Pancar Salatası',
  beignets: 'Beignet (Fransız Pişisi)',
  bibimbap: 'Bibimbap',
  bread_pudding: 'Ekmek Pudingi',
  breakfast_burrito: 'Kahvaltılık Burrito',
  bruschetta: 'Bruschetta',
  caesar_salad: 'Sezar Salata',
  cannoli: 'Cannoli',
  caprese_salad: 'Caprese Salata',
  carrot_cake: 'Havuçlu Kek',
  ceviche: 'Ceviche',
  cheesecake: 'Cheesecake',
  cheese_plate: 'Peynir Tabağı',
  chicken_curry: 'Köri Soslu Tavuk',
  chicken_quesadilla: 'Tavuklu Quesadilla',
  chicken_wings: 'Tavuk Kanat',
  chocolate_cake: 'Çikolatalı Pasta',
  chocolate_mousse: 'Çikolatalı Mus',
  churros: 'Churros',
  clam_chowder: 'İstiridye Çorbası',
  club_sandwich: 'Kulüp Sandviç',
  crab_cakes: 'Yengeç Köftesi',
  creme_brulee: 'Krem Brüle',
  croque_madame: 'Croque Madame',
  cup_cakes: 'Cupcake',
  deviled_eggs: 'Dolgulu Yumurta',
  donuts: 'Donut',
  dumplings: 'Mantı / Dumpling',
  edamame: 'Edamame',
  eggs_benedict: 'Eggs Benedict',
  escargots: 'Salyangoz (Escargot)',
  falafel: 'Falafel',
  filet_mignon: 'Bonfile (Filet Mignon)',
  fish_and_chips: 'Balık ve Patates Kızartması',
  foie_gras: 'Kaz Ciğeri (Foie Gras)',
  french_fries: 'Patates Kızartması',
  french_onion_soup: 'Fransız Soğan Çorbası',
  french_toast: 'Yumurtalı Ekmek (French Toast)',
  fried_calamari: 'Kalamar Tava',
  fried_rice: 'Kızarmış Pilav',
  frozen_yogurt: 'Dondurulmuş Yoğurt',
  garlic_bread: 'Sarımsaklı Ekmek',
  gnocchi: 'Gnocchi',
  greek_salad: 'Yunan Salatası',
  grilled_cheese_sandwich: 'Izgara Peynirli Tost',
  grilled_salmon: 'Izgara Somon',
  guacamole: 'Guacamole',
  gyoza: 'Gyoza',
  hamburger: 'Hamburger',
  hot_and_sour_soup: 'Acılı Ekşili Çorba',
  hot_dog: 'Sosisli Sandviç',
  huevos_rancheros: 'Huevos Rancheros',
  hummus: 'Humus',
  ice_cream: 'Dondurma',
  lasagna: 'Lazanya',
  lobster_bisque: 'Istakoz Çorbası',
  lobster_roll_sandwich: 'Istakozlu Sandviç',
  macaroni_and_cheese: 'Fırın Makarna (Mac & Cheese)',
  macarons: 'Makaron',
  miso_soup: 'Miso Çorbası',
  mussels: 'Midye',
  nachos: 'Nachos',
  omelette: 'Omlet',
  onion_rings: 'Soğan Halkası',
  oysters: 'İstiridye',
  pad_thai: 'Pad Thai',
  paella: 'Paella',
  pancakes: 'Pankek',
  panna_cotta: 'Panna Cotta',
  peking_duck: 'Pekin Ördeği',
  pho: 'Pho Çorbası',
  pizza: 'Pizza',
  pork_chop: 'Domuz Pirzola',
  poutine: 'Poutine',
  prime_rib: 'Fırında Antrikot',
  pulled_pork_sandwich: 'Tiftik Etli Sandviç',
  ramen: 'Ramen',
  ravioli: 'Ravioli',
  red_velvet_cake: 'Red Velvet Pasta',
  risotto: 'Risotto',
  samosa: 'Samosa Böreği',
  sashimi: 'Sashimi',
  scallops: 'Deniz Tarağı',
  seaweed_salad: 'Deniz Yosunu Salatası',
  shrimp_and_grits: 'Karides ve Mısır Lapası',
  spaghetti_bolognese: 'Spagetti Bolonez',
  spaghetti_carbonara: 'Spagetti Carbonara',
  spring_rolls: 'Çin Böreği (Spring Roll)',
  steak: 'Biftek',
  strawberry_shortcake: 'Çilekli Pasta',
  sushi: 'Suşi',
  tacos: 'Taco',
  takoyaki: 'Takoyaki',
  tiramisu: 'Tiramisu',
  tuna_tartare: 'Ton Balığı Tartar',
  waffles: 'Waffle',
};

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

  public readonly selectedModelId: WritableSignal<CnnArchitectureId> = signal('efficientnetb1');

  // Multi-model live comparison test box state
  public readonly testImageSource = signal<string | null>(null);
  public readonly testImageUrlInput = signal<string>('');
  public readonly isComparing = signal<boolean>(false);
  public readonly compareResults = signal<CnnModelComparisonResultDto[]>([]);
  public readonly compareError = signal<string | null>(null);

  public readonly models: WritableSignal<CnnBenchmarkModel[]> = signal([
    {
      id: 'efficientnetb1',
      i18nKey: 'EFFICIENTNETB1',
      name: 'EfficientNet-B1',
      top1Accuracy10Ep: '%66.02',
      macroF110Ep: '0.6536',
      valLoss10Ep: '1.3186',
      valAcc70Ep: '%88.42',
      trainAcc70Ep: '%87.61',
      valLoss70Ep: '0.4532',
      weightSize: '26 MB',
      tone: 'emerald',
      selectable: true,
    },
    {
      id: 'mobilenetv3',
      i18nKey: 'MOBILENETV3',
      name: 'MobileNetV3-Large',
      top1Accuracy10Ep: '%61.81',
      macroF110Ep: '0.6126',
      valLoss10Ep: '1.4563',
      valAcc70Ep: '%85.89',
      trainAcc70Ep: '%86.67',
      valLoss70Ep: '0.5661',
      weightSize: '17 MB',
      tone: 'lime',
      selectable: true,
    },
    {
      id: 'resnet50',
      i18nKey: 'RESNET50',
      name: 'ResNet-50',
      top1Accuracy10Ep: '%67.12',
      macroF110Ep: '0.6667',
      valLoss10Ep: '1.2570',
      valAcc70Ep: '%85.20',
      trainAcc70Ep: '%88.73',
      valLoss70Ep: '0.6089',
      weightSize: '91 MB',
      tone: 'purple',
      selectable: true,
    },
    {
      id: 'densenet121',
      i18nKey: 'DENSENET121',
      name: 'DenseNet-121',
      top1Accuracy10Ep: '%60.25',
      macroF110Ep: '0.5972',
      valLoss10Ep: '1.5228',
      valAcc70Ep: '%84.91',
      trainAcc70Ep: '%85.55',
      valLoss70Ep: '0.5849',
      weightSize: '28 MB',
      tone: 'fuchsia',
      selectable: true,
    },
    {
      id: 'vgg16',
      i18nKey: 'VGG16',
      name: 'VGG-16',
      top1Accuracy10Ep: '%48.70',
      macroF110Ep: '0.4803',
      valLoss10Ep: '2.1043',
      valAcc70Ep: '%0.99',
      trainAcc70Ep: '—',
      valLoss70Ep: '4.6151',
      weightSize: '528.0 MB',
      tone: 'rose',
      selectable: false,
    },
  ]);

  public readonly selectorModels = computed(() =>
    this.models().filter((m) => m.id !== 'vgg16')
  );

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
    const key = (raw || '').trim().toLowerCase();
    const isTr = (this.translate.currentLang() || 'tr').toLowerCase().startsWith('tr');
    if (isTr && FOOD_101_TR_LABELS[key]) {
      return FOOD_101_TR_LABELS[key];
    }
    return key
      .split('_')
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  public formatPercentText(confidence: number): string {
    const val = Math.round(confidence * 1000) / 10;
    const isTr = (this.translate.currentLang() || 'tr').toLowerCase().startsWith('tr');
    return isTr ? `%${val}` : `${val}%`;
  }

  public formatConfidencePercent(confidence: number): number {
    return Math.round(confidence * 1000) / 10;
  }
}
