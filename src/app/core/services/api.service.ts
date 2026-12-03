import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface UserProfileDto {
  name: string;
  email: string;
  activeAllergens: string[];
}

export interface RecipeDto {
  id: string;
  titleKey: string;
  recipeType: 'granny' | 'classic';
  imageUrl: string;
  tagKeys: string[];
  conflictingAllergens: string[];
  baseRecipeJson: Record<string, unknown>;
}

export interface SavedRecipeDto {
  id: string;
  sourceRecipeId: string | null;
  title: string;
  imageUrl: string;
  tagKeys: string[];
  adaptedRecipeJson: Record<string, unknown>;
  appliedRestrictions: string[];
  createdAt: string;
}

export interface ChatSessionDto {
  id: string;
  title: string;
  targetRecipeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageDto {
  id: string;
  sessionId: string;
  sender: 'user' | 'ai';
  messageText: string;
  imageUrl?: string | null;
  hiddenContext?: Record<string, unknown> | null;
  cnnMetadata?: Record<string, unknown> | null;
  createdAt: string;
}

export interface ChatSessionDetailDto extends ChatSessionDto {
  messages: ChatMessageDto[];
}

export interface DietaryRestrictionDto {
  code: string;
  i18nKey: string;
  description: string | null;
}

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = 'http://127.0.0.1:8000/api';

  // --- Profile & Dietary Restrictions ---

  getProfile(): Observable<UserProfileDto> {
    return this.http.get<UserProfileDto>(`${this.baseUrl}/profile`);
  }

  updateRestrictions(activeAllergens: string[]): Observable<UserProfileDto> {
    return this.http.put<UserProfileDto>(`${this.baseUrl}/profile/restrictions`, {
      activeAllergens,
    });
  }

  getDietaryRestrictions(): Observable<DietaryRestrictionDto[]> {
    return this.http.get<DietaryRestrictionDto[]>(`${this.baseUrl}/dietary-restrictions`);
  }

  addCustomRestriction(label: string): Observable<DietaryRestrictionDto> {
    return this.http.post<DietaryRestrictionDto>(`${this.baseUrl}/profile/restrictions/custom`, {
      label,
    });
  }

  // --- Catalog & Saved Recipes ---

  getRecipes(recipeType?: 'granny' | 'classic'): Observable<RecipeDto[]> {
    let params = new HttpParams();
    if (recipeType) {
      params = params.set('recipe_type', recipeType);
    }
    return this.http.get<RecipeDto[]>(`${this.baseUrl}/recipes`, { params });
  }

  getSavedRecipes(): Observable<SavedRecipeDto[]> {
    return this.http.get<SavedRecipeDto[]>(`${this.baseUrl}/saved-recipes`);
  }

  saveAdaptedRecipe(payload: Omit<SavedRecipeDto, 'id' | 'createdAt'>): Observable<SavedRecipeDto> {
    return this.http.post<SavedRecipeDto>(`${this.baseUrl}/saved-recipes`, payload);
  }

  deleteSavedRecipe(savedRecipeId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/saved-recipes/${savedRecipeId}`);
  }

  // --- Chat Sessions & Messages ---

  getChatSessions(): Observable<ChatSessionDto[]> {
    return this.http.get<ChatSessionDto[]>(`${this.baseUrl}/chat/sessions`);
  }

  createChatSession(title = 'New Recipe Chat', targetRecipeId?: string): Observable<ChatSessionDto> {
    return this.http.post<ChatSessionDto>(`${this.baseUrl}/chat/sessions`, {
      title,
      targetRecipeId: targetRecipeId ?? null,
    });
  }

  getChatSessionDetail(sessionId: string): Observable<ChatSessionDetailDto> {
    return this.http.get<ChatSessionDetailDto>(`${this.baseUrl}/chat/sessions/${sessionId}`);
  }

  addChatMessage(
    sessionId: string,
    payload: {
      sender: 'user' | 'ai';
      messageText: string;
      imageUrl?: string | null;
      hiddenContext?: Record<string, unknown> | null;
      cnnMetadata?: Record<string, unknown> | null;
    }
  ): Observable<ChatMessageDto> {
    return this.http.post<ChatMessageDto>(
      `${this.baseUrl}/chat/sessions/${sessionId}/messages`,
      payload
    );
  }
}