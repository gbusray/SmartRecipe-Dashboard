import { Component, OnInit, signal, WritableSignal, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';

export interface Recipe {
  id: string;
  title: string;         
  type: 'classic' | 'granny' | 'saved'; 
  imageUrl: string;
  tags: string[];        
}

export interface ActiveRestrictionBadge {
  code: string;
  displayText: string;
  isTranslated: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, TranslatePipe, RouterModule],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard implements OnInit {
  private router = inject(Router);
  private authService = inject(AuthService);
  private apiService = inject(ApiService);

  public activeProfile = computed(() => {
    const user = this.authService.currentUser();
    
    // Eğer kullanıcı yüklenmemişse boş döndür (Guard sayesinde pek olmaz ama best practice)
    if (!user) {
      return { name: 'Misafir', restrictions: [] as ActiveRestrictionBadge[]};
    }
    // Veritabanı anahtarlarını ('gluten_free') çeviri anahtarlarına ('ALLERGENS.GLUTEN_FREE') dönüştürüyoruz
    const formattedRestrictions: ActiveRestrictionBadge[] = user.activeAllergens.map((key) => {
      const normalized = key.trim().toLowerCase();

      if (normalized.startsWith('custom_')) {
        const cleanedLabel = normalized.replace(/^custom_/, '').replace(/_/g, ' ');
        return {
          code: key,
          displayText: cleanedLabel, // İstersen `custom: ${cleanedLabel}` yapabilirsin
          isTranslated: false,
        };
      }

      return {
        code: key,
        displayText: `ALLERGENS.${normalized.toUpperCase()}`,
        isTranslated: true,
      };
    });
    return {
      name: user.name,
      restrictions: formattedRestrictions
    };
  });

  public grannysRecipes: WritableSignal<Recipe[]> = signal([]);
  public savedRecipes: WritableSignal<Recipe[]> = signal([]);

  public activeFilter: WritableSignal<'all' | 'granny' | 'classic'> = signal('all');

  public filteredRecipes = computed(() => {
    const filter = this.activeFilter();
    const recipes = this.grannysRecipes();
    
    if (filter === 'all') return recipes;
    return recipes.filter(recipe => recipe.type === filter);
  });

  public activeCategoryTitle = computed(() => {
    const filter = this.activeFilter();
    switch (filter) {
      case 'granny': return 'DASHBOARD.TITLE_GRANNIES';
      case 'classic': return 'DASHBOARD.TITLE_CLASSICS';
      default: return 'DASHBOARD.ALL_RECIPES';
    }
  });

  ngOnInit(): void {
    this.authService.syncProfileFromBackend();
    this.loadCatalogRecipes();
    this.loadSavedRecipes();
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
        }));
        this.savedRecipes.set(mapped);
      },
      error: (err) => {
        console.error('Failed to load saved recipes from FastAPI:', err);
      },
    });
  }

  public setFilter(filter: 'all' | 'granny' | 'classic'): void {
    this.activeFilter.set(filter);
  }

  public goToProfile(): void {
    this.router.navigate(['/profile']);
  }

  public tryWithAI(recipe: Recipe): void {
    // Rationale: We pass the exact database ID so the AI can pull the strict JSON structure for context.
    this.router.navigate(['/chat'], { 
      queryParams: { 
        recipeId: recipe.id,
        recipeType: recipe.type,
        autoPromptKey: recipe.title
      } 
    });
  }
}