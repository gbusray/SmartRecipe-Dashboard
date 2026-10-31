import { Component, signal, WritableSignal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export interface DietaryProfile {
  id: string;
  name: string;
  restrictions: string[]; // Holds translation keys now!
}

export interface Recipe {
  id: string;
  title: string;          // Holds translation keys now!
  type: 'classic' | 'granny' | 'saved'; 
  imageUrl: string;
  tags: string[];         // Holds translation keys now!
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class Dashboard {
  public activeProfile: WritableSignal<DietaryProfile> = signal({
    id: 'p1',
    name: 'Gevher Büşra',
    restrictions: [
      'ALLERGENS.GLUTEN_FREE', 
      'ALLERGENS.DAIRY_FREE', 
      'ALLERGENS.NO_TOMATO', 
      'ALLERGENS.NO_MINT'
    ]
  });

  public grannysRecipes: WritableSignal<Recipe[]> = signal([
    {
      id: 'legacy_sw_meatballs_001',
      title: 'RECIPES.MEATBALLS',
      type: 'granny',
      imageUrl: 'https://images.unsplash.com/photo-1529042410759-befb1204b468?auto=format&fit=crop&q=80&w=800',
      tags: ['RECIPES.TAGS.LEGACY', 'RECIPES.TAGS.CONTAINS_DAIRY', 'RECIPES.TAGS.CONTAINS_GLUTEN']
    },
    {
      id: 'classic_burger_002',
      title: 'RECIPES.BURGER',
      type: 'classic',
      imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&q=80&w=800',
      tags: ['RECIPES.TAGS.CLASSIC', 'RECIPES.TAGS.HIGH_PROTEIN']
    }
  ]);

  public savedRecipes: WritableSignal<Recipe[]> = signal([
    {
      id: 's1',
      title: 'RECIPES.MATCHA',
      type: 'saved',
      imageUrl: 'https://images.unsplash.com/photo-1536514072410-5019a3c69182?auto=format&fit=crop&q=80&w=800',
      tags: ['ALLERGENS.DAIRY_FREE', 'RECIPES.TAGS.BEVERAGE']
    },
    {
      id: 's2',
      title: 'RECIPES.PANCAKES',
      type: 'saved',
      imageUrl: 'https://images.unsplash.com/photo-1528207776546-384cb1119671?auto=format&fit=crop&q=80&w=800',
      tags: ['ALLERGENS.GLUTEN_FREE', 'RECIPES.TAGS.BREAKFAST']
    }
  ]);

  public activeFilter: WritableSignal<'all' | 'granny' | 'classic'> = signal('all');

  public filteredRecipes = computed(() => {
    const filter = this.activeFilter();
    const recipes = this.grannysRecipes();
    
    if (filter === 'all') return recipes;
    return recipes.filter(recipe => recipe.type === filter);
  });

  constructor(private router: Router) {}

  public setFilter(filter: 'all' | 'granny' | 'classic'): void {
    this.activeFilter.set(filter);
  }

  public tryWithAI(recipe: Recipe): void {
    // Rationale: We pass the exact database ID so the AI can pull the strict JSON structure for context.
    this.router.navigate(['/chat'], { 
      queryParams: { 
        recipeId: recipe.id,
        recipeType: recipe.type,
        autoPromptKey: recipe.title // Let the chat component translate it!
      } 
    });
  }
}