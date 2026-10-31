import { Component, signal, WritableSignal, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-recipe-detail',
  standalone: true,
  imports: [CommonModule, TranslatePipe],
  templateUrl: './recipe-detail.html',
  //styleUrl: './recipe-detail.scss' // Keep empty for now, we rely on Tailwind!
})
export class RecipeDetail implements OnInit {
  public recipeId: WritableSignal<string> = signal('');
  
  constructor(
    private route: ActivatedRoute,
    private router: Router
  ) {}

  public ngOnInit(): void {
    // Subscribe to dynamic route parameters (e.g., /recipe/legacy_trilece_003)
    this.route.params.subscribe(params => {
      if (params['id']) {
        this.recipeId.set(params['id']);
      }
    });
  }

  public goBack(): void {
    this.router.navigate(['/dashboard']);
  }

  public adaptWithAI(): void {
    // Routes directly to the Smart Assistant with the exact database identifier
    this.router.navigate(['/chat'], {
      queryParams: {
        recipeId: this.recipeId(),
        recipeType: 'granny',
        autoPromptKey: 'RECIPES.TRILECE'
      }
    });
  }
}