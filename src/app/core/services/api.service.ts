import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UserProfileDto {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  hasPassword?: boolean;
  activeAllergens: string[];
}

export interface AuthResponseDto {
  accessToken: string;
  tokenType: string;
  user: UserProfileDto;
}

export interface ForgotPasswordResponseDto {
  message: string;
  expiresInMinutes: number;
  devResetCode?: string | null;
}

export interface MessageResponseDto {
  message: string;
}

export interface RecipeDto {
  id: string;
  titleKey: string;
  recipeType: 'granny' | 'classic' | 'home_legends';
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

export interface ActiveRestrictionContextDto {
  code: string;
  label: string;
  isCustom?: boolean;
  description?: string | null;
}

export interface ChatPreferencesDto {
  appliance: 'standard' | 'thermomix' | 'airfryer';
  servings?: number | null;
}

export interface AllergenAlertDto {
  allergenCode?: string | null;
  allergenLabel: string;
  severity: 'critical' | 'warning' | 'info';
  conflictingIngredient: string;
  reason: string;
}

export interface IngredientSubstitutionDto {
  originalIngredient: string;
  replacementIngredient: string;
  ratioOrAmount: string;
  reason: string;
  affectedRestrictionCode?: string | null;
}

export interface AdaptedIngredientDto {
  item: string;
  amount: string;
  isSubstituted: boolean;
  note?: string | null;
}

export interface ApplianceTipDto {
  appliance: string;
  instruction?: string;
  steps?: string[];
}

export interface AdaptedRecipeDetailDto {
  title: string;
  servings: number;
  prepTimeMin: number;
  ingredients: AdaptedIngredientDto[];
  steps: string[];
  standardSteps?: string[];
  applianceTips: ApplianceTipDto[];
  safetyNotes: string[];
}

export interface RecipeAdaptationPayloadDto {
  responseType: 'recipe_adaptation' | 'general_chat' | 'clarification_needed';
  language: 'tr' | 'en';
  safetyStatus: 'safe' | 'adapted_with_warnings' | 'unsafe_cannot_adapt';
  summaryText: string;
  appliedRestrictions: ActiveRestrictionContextDto[];
  allergenAlerts: AllergenAlertDto[];
  substitutions: IngredientSubstitutionDto[];
  adaptedRecipe?: AdaptedRecipeDetailDto | null;
  followUpSuggestions: string[];
}

export interface CnnPredictionMetadataDto {
  predictedClass?: string;
  confidence?: number;
  topPredictions?: { label: string; confidence: number }[];
  model?: string;
}

export interface ChatMessageDto {
  id: string;
  sessionId: string;
  sender: 'user' | 'ai';
  messageText: string;
  imageUrl?: string | null;
  hiddenContext?: Record<string, unknown> | null;
  cnnMetadata?: CnnPredictionMetadataDto | null;
  adaptationData?: RecipeAdaptationPayloadDto | null;
  createdAt: string;
}

export interface ChatTurnResponseDto {
  userMessage: ChatMessageDto;
  aiMessage?: ChatMessageDto | null;
}

export interface ChatMessageCreatePayloadDto {
  sender: 'user' | 'ai';
  messageText: string;
  language?: 'tr' | 'en';
  imageUrl?: string | null;
  hiddenContext?: Record<string, unknown> | null;
  cnnMetadata?: CnnPredictionMetadataDto | null;
  activeRestrictions?: ActiveRestrictionContextDto[] | null;
  preferences?: ChatPreferencesDto | null;
}

export interface ChatSessionDetailDto extends ChatSessionDto {
  messages: ChatMessageDto[];
}

export interface DietaryRestrictionDto {
  code: string;
  i18nKey: string;
  description: string | null;
}

export interface CnnModelInfoDto {
  id: string;
  name: string;
  available: boolean;
  weightsFile?: string | null;
  imageSize: number;
}

export interface CnnPredictionItemDto {
  label: string;
  confidence: number;
}

export interface CnnModelComparisonResultDto {
  modelId: string;
  modelName: string;
  weightsFile: string;
  predictedClass: string;
  confidence: number;
  topPredictions: CnnPredictionItemDto[];
  inferenceMs: number;
}

export interface CnnCompareResponseDto {
  results: CnnModelComparisonResultDto[];
}

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiOrigin}/api`;

  // --- Authentication ---

  register(payload: {
    name: string;
    email: string;
    password: string;
    activeAllergens: string[];
    customRestrictions?: string[];
  }): Observable<AuthResponseDto> {
    return this.http.post<AuthResponseDto>(`${this.baseUrl}/auth/register`, payload);
  }

  login(payload: { email: string; password: string }): Observable<AuthResponseDto> {
    return this.http.post<AuthResponseDto>(`${this.baseUrl}/auth/login`, payload);
  }

  googleLogin(idToken: string): Observable<AuthResponseDto> {
    return this.http.post<AuthResponseDto>(`${this.baseUrl}/auth/google`, { idToken });
  }

  changePassword(payload: {
    currentPassword?: string | null;
    newPassword: string;
  }): Observable<MessageResponseDto> {
    return this.http.put<MessageResponseDto>(`${this.baseUrl}/auth/change-password`, payload);
  }

  forgotPassword(email: string): Observable<ForgotPasswordResponseDto> {
    return this.http.post<ForgotPasswordResponseDto>(`${this.baseUrl}/auth/forgot-password`, {
      email,
    });
  }

  resetPassword(payload: {
    email: string;
    resetCode: string;
    newPassword: string;
  }): Observable<MessageResponseDto> {
    return this.http.post<MessageResponseDto>(`${this.baseUrl}/auth/reset-password`, payload);
  }

  // --- Profile & Dietary Restrictions ---

  getProfile(): Observable<UserProfileDto> {
    return this.http.get<UserProfileDto>(`${this.baseUrl}/profile`);
  }

  updateProfile(payload: { name: string; email: string }): Observable<UserProfileDto> {
    return this.http.put<UserProfileDto>(`${this.baseUrl}/profile`, payload);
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

  getRecipes(recipeType?: 'granny' | 'classic' | 'home_legends'): Observable<RecipeDto[]> {
    let params = new HttpParams();
    if (recipeType) {
      params = params.set('recipe_type', recipeType);
    }
    return this.http.get<RecipeDto[]>(`${this.baseUrl}/recipes`, { params });
  }

  getRecipeDetail(recipeId: string): Observable<RecipeDto> {
    return this.http.get<RecipeDto>(`${this.baseUrl}/recipes/${recipeId}`);
  }

  getSavedRecipes(): Observable<SavedRecipeDto[]> {
    return this.http.get<SavedRecipeDto[]>(`${this.baseUrl}/saved-recipes`);
  }

  getSavedRecipeDetail(savedRecipeId: string): Observable<SavedRecipeDto> {
    return this.http.get<SavedRecipeDto>(`${this.baseUrl}/saved-recipes/${savedRecipeId}`);
  }

  saveAdaptedRecipe(payload: Omit<SavedRecipeDto, 'id' | 'createdAt'>): Observable<SavedRecipeDto> {
    return this.http.post<SavedRecipeDto>(`${this.baseUrl}/saved-recipes`, payload);
  }

  updateSavedRecipe(
    savedRecipeId: string,
    payload: { imageUrl?: string; title?: string }
  ): Observable<SavedRecipeDto> {
    return this.http.patch<SavedRecipeDto>(
      `${this.baseUrl}/saved-recipes/${savedRecipeId}`,
      payload
    );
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
    payload: ChatMessageCreatePayloadDto
  ): Observable<ChatTurnResponseDto> {
    return this.http.post<ChatTurnResponseDto>(
      `${this.baseUrl}/chat/sessions/${sessionId}/messages`,
      payload
    );
  }

  // --- CNN Model Registry & Multi-Model Comparison ---

  getCnnModels(): Observable<CnnModelInfoDto[]> {
    return this.http.get<CnnModelInfoDto[]>(`${this.baseUrl}/cnn/models`);
  }

  compareCnnModels(imageSource: string, topK = 3): Observable<CnnCompareResponseDto> {
    return this.http.post<CnnCompareResponseDto>(`${this.baseUrl}/cnn/compare`, {
      imageSource,
      topK,
    });
  }
}