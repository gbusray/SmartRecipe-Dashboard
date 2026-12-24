import { Component, computed, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { combineLatest } from 'rxjs';
import {
  ApiService,
  ApplianceTipDto,
  DietaryRestrictionDto,
  RecipeDto,
  SavedRecipeDto,
} from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import {
  findConflictingUserRestrictions,
  formatRestrictionDisplay,
} from '../../core/utils/allergen-matching';

export interface ParsedIngredient {
  item: string;
  amount: string;
  i18nKey?: string | null;
  allergenFlag?: string | null;
  isSubstituted?: boolean;
  note?: string | null;
  isConflicting: boolean;
}

export interface RelatedRecipeLink {
  id: string;
  titleKey: string;
  subtitleTr?: string | null;
  subtitleEn?: string | null;
}

export interface RecipeDetailViewModel {
  id: string;
  source: 'catalog' | 'saved';
  recipeType: 'granny' | 'classic' | 'home_legends' | 'saved';
  title: string;
  imageUrl: string;
  tagKeys: string[];
  servings: number | null;
  prepTimeMin: number | null;
  ingredients: ParsedIngredient[];
  steps: string[];
  standardSteps: string[];
  conflictingAllergens: string[];
  appliedRestrictions: string[];
  applianceTips: ApplianceTipDto[];
  safetyNotes: string[];
  relatedRecipes: RelatedRecipeLink[];
  sourceUrl?: string | null;
  sourceLabel?: string | null;
  sourceNoteTr?: string | null;
  sourceNoteEn?: string | null;
  originalNotebookText?: string | null;
  adaptedClassicText?: string | null;
  images: string[];
}

type RawLoadedRecipe =
  | { source: 'catalog'; dto: RecipeDto }
  | { source: 'saved'; dto: SavedRecipeDto };

@Component({
  selector: 'app-recipe-detail',
  standalone: true,
  imports: [CommonModule, TranslatePipe, RouterModule],
  templateUrl: './recipe-detail.html',
})
export class RecipeDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly apiService = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly translate = inject(TranslateService);

  public isLoading: WritableSignal<boolean> = signal(true);
  public notFound: WritableSignal<boolean> = signal(false);
  private readonly rawLoaded: WritableSignal<RawLoadedRecipe | null> = signal(null);
  private readonly restrictionCatalog = signal<Record<string, DietaryRestrictionDto>>({});
  private readonly activeLang = signal<'tr' | 'en'>('tr');

  // Saved recipe cover photo editor state
  public isEditingPhoto = signal(false);
  public isLightboxOpen = signal(false);
  public activeImageIndex = signal(0);
  public photoUrlInput = signal('');
  public isSavingPhoto = signal(false);
  public photoStatusMsg = signal<string | null>(null);
  public photoErrorMsg = signal<string | null>(null);

  public readonly isLoggedIn = this.authService.isLoggedIn;

  // Reactively re-maps ingredients, steps, tips, and notes whenever language toggles EN <-> TR
  public readonly recipe = computed<RecipeDetailViewModel | null>(() => {
    const loaded = this.rawLoaded();
    const lang = this.activeLang();
    if (!loaded) return null;

    return loaded.source === 'saved'
      ? this.mapSavedRecipe(loaded.dto, lang)
      : this.mapCatalogRecipe(loaded.dto, lang);
  });

  public readonly matchedConflicts = computed(() => {
    const rec = this.recipe();
    const userAllergens = this.authService.currentUser()?.activeAllergens ?? [];
    const catalog = this.restrictionCatalog();

    if (!rec || rec.source === 'saved') return [];
    const codes = findConflictingUserRestrictions(rec.conflictingAllergens, userAllergens);
    return codes.map((code) => formatRestrictionDisplay(code, catalog));
  });

  public readonly formattedAppliedRestrictions = computed(() => {
    const rec = this.recipe();
    const catalog = this.restrictionCatalog();
    if (!rec) return [];
    return rec.appliedRestrictions.map((code) => formatRestrictionDisplay(code, catalog));
  });

  public readonly ingredientsWithConflicts = computed<ParsedIngredient[]>(() => {
    const rec = this.recipe();
    const userAllergens = this.authService.currentUser()?.activeAllergens ?? [];
    if (!rec) return [];

    return rec.ingredients.map((ing) => ({
      ...ing,
      isConflicting:
        rec.source === 'catalog' && !!ing.allergenFlag
          ? findConflictingUserRestrictions([ing.allergenFlag], userAllergens).length > 0
          : false,
    }));
  });

  public ngOnInit(): void {
    this.activeLang.set(this.resolveLang());
    this.translate.onLangChange.subscribe(() => {
      this.activeLang.set(this.resolveLang());
    });

    this.loadRestrictionCatalog();

    combineLatest([this.route.params, this.route.queryParams]).subscribe(
      ([params, queryParams]) => {
        const id = params['id'];
        const source = queryParams['source'] === 'saved' ? 'saved' : 'catalog';
        if (id) {
          this.loadRecipe(id, source);
        }
      }
    );
  }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public openLightbox(): void {
    this.isLightboxOpen.set(true);
  }

  public closeLightbox(): void {
    this.isLightboxOpen.set(false);
  }

  public prevImage(total: number, event?: Event): void {
    event?.stopPropagation();
    if (total <= 1) return;
    this.activeImageIndex.update((idx) => (idx - 1 + total) % total);
  }

  public nextImage(total: number, event?: Event): void {
    event?.stopPropagation();
    if (total <= 1) return;
    this.activeImageIndex.update((idx) => (idx + 1) % total);
  }

  public selectImage(index: number, event?: Event): void {
    event?.stopPropagation();
    this.activeImageIndex.set(index);
  }

  public adaptWithAI(): void {
    const rec = this.recipe();
    if (!rec) return;

    this.router.navigate(['/chat'], {
      queryParams: {
        recipeId: rec.id,
        recipeType: rec.recipeType,
        autoPromptKey: rec.title,
      },
    });
  }

  public getSourceNote(rec: RecipeDetailViewModel): string | null {
    if (this.activeLang() === 'tr') {
      return rec.sourceNoteTr || rec.sourceNoteEn || null;
    }
    return rec.sourceNoteEn || rec.sourceNoteTr || null;
  }

  public getRelatedSubtitle(rel: RelatedRecipeLink): string | null {
    if (this.activeLang() === 'tr') {
      return rel.subtitleTr || rel.subtitleEn || null;
    }
    return rel.subtitleEn || rel.subtitleTr || null;
  }

  public togglePhotoEditor(): void {
    const next = !this.isEditingPhoto();
    this.isEditingPhoto.set(next);
    this.photoErrorMsg.set(null);
    this.photoStatusMsg.set(null);
    if (next) {
      const currentUrl = this.recipe()?.imageUrl || '';
      this.photoUrlInput.set(currentUrl.startsWith('data:') ? '' : currentUrl);
    }
  }

  public updatePhotoUrlInput(event: Event): void {
    this.photoUrlInput.set((event.target as HTMLInputElement).value);
  }

  public onPhotoFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !file.type.startsWith('image/')) {
      return;
    }

    this.compressImageFile(file)
      .then((dataUrl) => this.persistSavedPhoto(dataUrl))
      .catch(() => {
        this.photoErrorMsg.set(this.translate.instant('RECIPE_DETAIL.PHOTO_ERROR'));
      });
  }

  public savePhotoUrl(): void {
    const url = this.photoUrlInput().trim();
    if (!url) return;
    this.persistSavedPhoto(url);
  }

  private persistSavedPhoto(newImageUrl: string): void {
    const loaded = this.rawLoaded();
    if (!loaded || loaded.source !== 'saved' || this.isSavingPhoto()) {
      return;
    }

    this.isSavingPhoto.set(true);
    this.photoErrorMsg.set(null);
    this.photoStatusMsg.set(null);

    this.apiService
      .updateSavedRecipe(loaded.dto.id, { imageUrl: newImageUrl })
      .subscribe({
        next: (updated: SavedRecipeDto) => {
          this.rawLoaded.set({ source: 'saved', dto: updated });
          this.isSavingPhoto.set(false);
          this.isEditingPhoto.set(false);
          this.photoStatusMsg.set(this.translate.instant('RECIPE_DETAIL.PHOTO_UPDATED'));
          setTimeout(() => this.photoStatusMsg.set(null), 3500);
        },
        error: () => {
          this.isSavingPhoto.set(false);
          this.photoErrorMsg.set(this.translate.instant('RECIPE_DETAIL.PHOTO_ERROR'));
        },
      });
  }

  private compressImageFile(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const maxWidth = 1200;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const width = Math.round(img.width * scale);
          const height = Math.round(img.height * scale);

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  private resolveLang(): 'tr' | 'en' {
    const raw = (this.translate.currentLang() || 'tr').toLowerCase();
    return raw.startsWith('en') ? 'en' : 'tr';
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
      error: (err) => console.error('Failed to load dietary restriction lookup:', err),
    });
  }

  private loadRecipe(id: string, source: 'catalog' | 'saved'): void {
    this.isLoading.set(true);
    this.notFound.set(false);
    this.rawLoaded.set(null);

    if (source === 'saved') {
      this.apiService.getSavedRecipeDetail(id).subscribe({
        next: (saved: SavedRecipeDto) => {
          this.rawLoaded.set({ source: 'saved', dto: saved });
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.notFound.set(true);
        },
      });
      return;
    }

    this.apiService.getRecipeDetail(id).subscribe({
      next: (catalogRecipe: RecipeDto) => {
        this.rawLoaded.set({ source: 'catalog', dto: catalogRecipe });
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.notFound.set(true);
      },
    });
  }

  private parseRecipeJson(
    raw: Record<string, unknown> | null | undefined,
    lang: 'tr' | 'en'
  ) {
    const obj = (raw ?? {}) as Record<string, unknown>;
    const localizedBlock =
      lang === 'en' && obj['en'] && typeof obj['en'] === 'object'
        ? (obj['en'] as Record<string, unknown>)
        : obj;

    const rawIngredients = Array.isArray(localizedBlock['ingredients'])
      ? localizedBlock['ingredients']
      : Array.isArray(obj['ingredients'])
        ? obj['ingredients']
        : [];
    const ingredients: ParsedIngredient[] = rawIngredients.map((entry) => {
      const e = (entry ?? {}) as Record<string, unknown>;
      const localizedItem =
        lang === 'en' && typeof e['item_en'] === 'string' && e['item_en'].trim().length > 0
          ? e['item_en']
          : String(e['item'] ?? '');
      const localizedAmount =
        lang === 'en' && typeof e['amount_en'] === 'string' && e['amount_en'].trim().length > 0
          ? e['amount_en']
          : String(e['amount'] ?? '');
      const localizedNote =
        lang === 'en' && typeof e['note_en'] === 'string' && e['note_en'].trim().length > 0
          ? e['note_en']
          : typeof e['note'] === 'string'
            ? e['note']
            : null;
      return {
        item: localizedItem,
        amount: localizedAmount,
        i18nKey: typeof e['i18n_key'] === 'string' ? e['i18n_key'] : null,
        allergenFlag: typeof e['allergen_flag'] === 'string' ? e['allergen_flag'] : null,
        isSubstituted: Boolean(e['isSubstituted'] ?? e['is_substituted'] ?? false),
        note: localizedNote,
        isConflicting: false,
      };
    });

    const rawSteps =
      lang === 'en' && Array.isArray(obj['steps_en']) && obj['steps_en'].length > 0
        ? obj['steps_en']
        : Array.isArray(localizedBlock['steps'])
          ? localizedBlock['steps']
          : Array.isArray(obj['steps'])
            ? obj['steps']
            : [];
    const steps = rawSteps.map((s) => String(s)).filter((s) => s.trim().length > 0);

    const rawStandardSteps = Array.isArray(localizedBlock['standard_steps'])
      ? localizedBlock['standard_steps']
      : Array.isArray(localizedBlock['standardSteps'])
        ? localizedBlock['standardSteps']
        : Array.isArray(obj['standard_steps'])
          ? obj['standard_steps']
          : Array.isArray(obj['standardSteps'])
            ? obj['standardSteps']
            : [];
    const standardSteps = rawStandardSteps.map((s) => String(s)).filter((s) => s.trim().length > 0);

    const rawTips = Array.isArray(localizedBlock['appliance_tips'])
      ? localizedBlock['appliance_tips']
      : Array.isArray(localizedBlock['applianceTips'])
        ? localizedBlock['applianceTips']
        : Array.isArray(obj['appliance_tips'])
          ? obj['appliance_tips']
          : Array.isArray(obj['applianceTips'])
            ? obj['applianceTips']
            : [];
    const applianceTips: ApplianceTipDto[] = rawTips.map((tip) => {
      const t = (tip ?? {}) as Record<string, unknown>;
      return {
        appliance: String(t['appliance'] ?? ''),
        instruction: typeof t['instruction'] === 'string' ? t['instruction'] : '',
        steps: Array.isArray(t['steps']) ? t['steps'].map((s) => String(s)) : [],
      };
    });

    const rawNotes = Array.isArray(localizedBlock['safety_notes'])
      ? localizedBlock['safety_notes']
      : Array.isArray(localizedBlock['safetyNotes'])
        ? localizedBlock['safetyNotes']
        : Array.isArray(obj['safety_notes'])
          ? obj['safety_notes']
          : Array.isArray(obj['safetyNotes'])
            ? obj['safetyNotes']
            : [];
    const safetyNotes = rawNotes.map((n) => String(n)).filter((n) => n.trim().length > 0);

    const servings =
      typeof obj['servings'] === 'number' ? obj['servings'] : null;
    const prepTimeMin =
      typeof obj['prep_time_min'] === 'number'
        ? obj['prep_time_min']
        : typeof obj['prepTimeMin'] === 'number'
          ? obj['prepTimeMin']
          : null;

    const sourceUrl = typeof obj['source_url'] === 'string' ? obj['source_url'] : null;
    const sourceLabel = typeof obj['source_label'] === 'string' ? obj['source_label'] : null;
    const sourceNoteTr = typeof obj['source_note_tr'] === 'string' ? obj['source_note_tr'] : null;
    const sourceNoteEn = typeof obj['source_note_en'] === 'string' ? obj['source_note_en'] : null;
    const originalNotebookText =
      typeof obj['original_notebook_text'] === 'string' ? obj['original_notebook_text'] : null;
    const adaptedClassicText =
      typeof obj['adapted_classic_text'] === 'string' ? obj['adapted_classic_text'] : null;
    const images = Array.isArray(obj['images'])
      ? obj['images'].filter((u): u is string => typeof u === 'string' && u.length > 0)
      : [];

    const rawRelated = Array.isArray(obj['related_recipes']) ? obj['related_recipes'] : [];
    const relatedRecipes: RelatedRecipeLink[] = rawRelated
      .map((entry) => {
        const r = (entry ?? {}) as Record<string, unknown>;
        return {
          id: String(r['id'] ?? ''),
          titleKey: String(r['title_key'] ?? r['titleKey'] ?? ''),
          subtitleTr: typeof r['subtitle_tr'] === 'string' ? r['subtitle_tr'] : null,
          subtitleEn: typeof r['subtitle_en'] === 'string' ? r['subtitle_en'] : null,
        };
      })
      .filter((r) => r.id.length > 0 && r.titleKey.length > 0);

    return {
      servings,
      prepTimeMin,
      ingredients,
      steps,
      standardSteps,
      applianceTips,
      safetyNotes,
      relatedRecipes,
      sourceUrl,
      sourceLabel,
      sourceNoteTr,
      sourceNoteEn,
      originalNotebookText,
      adaptedClassicText,
      images,
    };
  }

  private mapCatalogRecipe(dto: RecipeDto, lang: 'tr' | 'en'): RecipeDetailViewModel {
    const parsed = this.parseRecipeJson(dto.baseRecipeJson, lang);
    return {
      id: dto.id,
      source: 'catalog',
      recipeType: dto.recipeType,
      title: dto.titleKey,
      imageUrl: dto.imageUrl,
      tagKeys: dto.tagKeys || [],
      servings: parsed.servings,
      prepTimeMin: parsed.prepTimeMin,
      ingredients: parsed.ingredients,
      steps: parsed.steps,
      standardSteps: parsed.standardSteps,
      conflictingAllergens: dto.conflictingAllergens || [],
      appliedRestrictions: [],
      applianceTips: parsed.applianceTips,
      safetyNotes: parsed.safetyNotes,
      relatedRecipes: parsed.relatedRecipes,
      sourceUrl: parsed.sourceUrl,
      sourceLabel: parsed.sourceLabel,
      sourceNoteTr: parsed.sourceNoteTr,
      sourceNoteEn: parsed.sourceNoteEn,
      originalNotebookText: parsed.originalNotebookText,
      adaptedClassicText: parsed.adaptedClassicText,
      images: parsed.images.length > 0 ? parsed.images : [dto.imageUrl],
    };
  }

  private mapSavedRecipe(dto: SavedRecipeDto, lang: 'tr' | 'en'): RecipeDetailViewModel {
    const parsed = this.parseRecipeJson(dto.adaptedRecipeJson, lang);
    return {
      id: dto.id,
      source: 'saved',
      recipeType: 'saved',
      title: dto.title,
      imageUrl: dto.imageUrl,
      images: parsed.images.length > 0 ? parsed.images : [dto.imageUrl],
      tagKeys: dto.tagKeys || [],
      servings: parsed.servings,
      prepTimeMin: parsed.prepTimeMin,
      ingredients: parsed.ingredients,
      steps: parsed.steps,
      standardSteps: parsed.standardSteps,
      conflictingAllergens: [],
      appliedRestrictions: dto.appliedRestrictions || [],
      applianceTips: parsed.applianceTips,
      safetyNotes: parsed.safetyNotes,
      relatedRecipes: [],
    };
  }
}
