import { Component, OnInit, signal, WritableSignal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';
import { ApiService, DietaryRestrictionDto } from '../../core/services/api.service';
import {
  findConflictingUserRestrictions,
  formatRestrictionDisplay,
} from '../../core/utils/allergen-matching';

export interface ActiveRestrictionBadge {
  code: string;
  displayText: string;
  isTranslated: boolean;
  isCustom: boolean;
}

export type CatalogFilterType = 'all' | 'granny' | 'home_legends' | 'classic';

export interface Recipe {
  id: string;
  title: string;
  type: 'classic' | 'granny' | 'home_legends' | 'saved';
  imageUrl: string;
  tags: string[];
  conflictingAllergens: string[];
}

export interface EnrichedCatalogRecipe extends Recipe {
  matchedConflicts: ActiveRestrictionBadge[];
  isCompatible: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, TranslatePipe, RouterModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);
  private readonly apiService = inject(ApiService);
  private readonly translate = inject(TranslateService);

  public readonly isLoggedIn = this.authService.isLoggedIn;
  private readonly restrictionCatalog = signal<Record<string, DietaryRestrictionDto>>({});
  private readonly translationsTick = signal(0);

  public activeProfile = computed(() => {
    const user = this.authService.currentUser();
    const catalog = this.restrictionCatalog();

    if (!user) {
      return { name: 'Misafir', restrictions: [] as ActiveRestrictionBadge[] };
    }

    const formattedRestrictions: ActiveRestrictionBadge[] = user.activeAllergens.map((key) =>
      formatRestrictionDisplay(key, catalog)
    );

    return {
      name: user.name,
      restrictions: formattedRestrictions,
    };
  });

  public grannysRecipes: WritableSignal<Recipe[]> = signal([]);
  public savedRecipes: WritableSignal<Recipe[]> = signal([]);
  public deletingSavedId = signal<string | null>(null);

  public activeFilter: WritableSignal<CatalogFilterType> = signal('all');

  public filteredRecipes = computed<EnrichedCatalogRecipe[]>(() => {
    const filter = this.activeFilter();
    const recipes = this.grannysRecipes();
    const userAllergens = this.authService.currentUser()?.activeAllergens ?? [];
    const catalog = this.restrictionCatalog();
    const lang = this.translate.currentLang() || 'tr';
    this.translationsTick();

    const subset =
      filter === 'all' ? recipes : recipes.filter((recipe) => recipe.type === filter);

    return subset
      .map((recipe) => {
        const matchedCodes = findConflictingUserRestrictions(
          recipe.conflictingAllergens,
          userAllergens
        );
        return {
          ...recipe,
          matchedConflicts: matchedCodes.map((code) => formatRestrictionDisplay(code, catalog)),
          isCompatible: matchedCodes.length === 0,
        };
      })
      .sort((a, b) => {
        const titleA = this.translate.instant(a.title);
        const titleB = this.translate.instant(b.title);
        return titleA.localeCompare(titleB, lang === 'en' ? 'en' : 'tr', { sensitivity: 'base' });
      });
  });

  public activeCategoryTitle = computed(() => {
    const filter = this.activeFilter();
    switch (filter) {
      case 'granny':
        return 'DASHBOARD.TITLE_GRANNIES';
      case 'home_legends':
        return 'DASHBOARD.TITLE_HOME_LEGENDS';
      case 'classic':
        return 'DASHBOARD.TITLE_CLASSICS';
      default:
        return 'DASHBOARD.ALL_RECIPES';
    }
  });

  public activeCategoryDescription = computed<string | null>(() => {
    const filter = this.activeFilter();
    if (filter === 'granny') {
      return 'DASHBOARD.FILTER_DESCRIPTIONS.GRANNIES';
    }
    if (filter === 'home_legends') {
      return 'DASHBOARD.FILTER_DESCRIPTIONS.HOME_LEGENDS';
    }
    return null;
  });

  ngOnInit(): void {
    this.translate.onTranslationChange.subscribe(() => this.translationsTick.update((n) => n + 1));
    this.loadRestrictionCatalog();
    this.loadCatalogRecipes();
    if (this.authService.isLoggedIn()) {
      this.authService.syncProfileFromBackend();
      this.loadSavedRecipes();
    } else {
      this.savedRecipes.set([]);
    }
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
        console.error('Failed to load dietary restriction lookup on dashboard:', err);
      },
    });
  }

  private loadCatalogRecipes(): void {
    this.apiService.getRecipes().subscribe({
      next: (recipes) => {
        const mapped: Recipe[] = recipes.map((item) => ({
          id: item.id,
          title: item.titleKey,
          type: item.recipeType,
          imageUrl: item.imageUrl,
          tags: item.tagKeys,
          conflictingAllergens: item.conflictingAllergens || [],
        }));
        this.grannysRecipes.set(mapped);
      },
      error: (err) => {
        console.error('Failed to load catalog recipes from FastAPI:', err);
      },
    });
  }

  private loadSavedRecipes(): void {
    this.apiService.getSavedRecipes().subscribe({
      next: (saved) => {
        const mapped: Recipe[] = saved.map((item) => ({
          id: item.id,
          title: item.title,
          type: 'saved',
          imageUrl: item.imageUrl,
          tags: item.tagKeys,
          conflictingAllergens: [],
        }));
        this.savedRecipes.set(mapped);
      },
      error: (err) => {
        console.error('Failed to load saved recipes from FastAPI:', err);
      },
    });
  }

  public setFilter(filter: CatalogFilterType): void {
    this.activeFilter.set(filter);
  }

  public getCategoryBadgeKey(type: Recipe['type']): string {
    switch (type) {
      case 'granny':
        return 'DASHBOARD.FILTERS.GRANNIES';
      case 'home_legends':
        return 'DASHBOARD.FILTERS.HOME_LEGENDS';
      default:
        return 'DASHBOARD.FILTERS.CLASSICS';
    }
  }

  public getCategoryTooltipKey(type: Recipe['type']): string | null {
    if (type === 'granny') {
      return 'DASHBOARD.FILTER_DESCRIPTIONS.GRANNIES';
    }
    if (type === 'home_legends') {
      return 'DASHBOARD.FILTER_DESCRIPTIONS.HOME_LEGENDS';
    }
    return null;
  }

  public goToProfile(): void {
    this.router.navigate(['/profile']);
  }

  public openSavedRecipe(recipe: Recipe): void {
    this.router.navigate(['/recipe', recipe.id], {
      queryParams: { source: 'saved' },
    });
  }

  public deleteSavedRecipe(event: Event, recipe: Recipe): void {
    event.stopPropagation();
    event.preventDefault();
    if (this.deletingSavedId() === recipe.id) return;

    this.deletingSavedId.set(recipe.id);
    this.apiService.deleteSavedRecipe(recipe.id).subscribe({
      next: () => {
        this.savedRecipes.update((list) => list.filter((item) => item.id !== recipe.id));
        this.deletingSavedId.set(null);
      },
      error: (err) => {
        console.error('Failed to delete saved recipe:', err);
        this.deletingSavedId.set(null);
      },
    });
  }

  public tryWithAI(recipe: Recipe): void {
    this.router.navigate(['/chat'], {
      queryParams: {
        recipeId: recipe.id,
        recipeType: recipe.type,
        autoPromptKey: recipe.title,
      },
    });
  }
}
