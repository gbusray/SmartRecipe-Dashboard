import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Sidebar } from './shared/components/sidebar/sidebar';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, Sidebar],
  templateUrl: './app.html',
  styleUrl: './app.css'
})

export class App {
  constructor(private translate: TranslateService) {
    // Set fallback language
    this.translate.setFallbackLang('tr');

    // Restore persisted language if available, otherwise default to Turkish
    const savedLang = localStorage.getItem('smartrecipe_lang');
    const initialLang = savedLang === 'tr' || savedLang === 'en' ? savedLang : 'tr';
    this.translate.use(initialLang);

    // Keep localStorage synced whenever language changes (manual toggle or chat auto-detect)
    this.translate.onLangChange.subscribe((event) => {
      if (event.lang === 'tr' || event.lang === 'en') {
        localStorage.setItem('smartrecipe_lang', event.lang);
      }
    });
  }

  // Method to trigger language switch from the UI toggle
  switchLanguage(language: string) {
    this.translate.use(language);
  }
}