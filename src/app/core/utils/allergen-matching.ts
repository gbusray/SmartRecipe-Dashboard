import { DietaryRestrictionDto } from '../services/api.service';

/**
 * Semantic equivalence groups so user restrictions like `no_wheat_gluten`
 * or `no_milk_cheese_ok` accurately match catalog flags like `gluten_free`
 * or `dairy_free`.
 */
const RESTRICTION_EQUIVALENCE: Record<string, string[]> = {
  gluten_free: ['gluten_free', 'no_wheat_gluten', 'no_gluten', 'no_wheat'],
  no_wheat_gluten: ['gluten_free', 'no_wheat_gluten', 'no_gluten', 'no_wheat'],
  no_gluten: ['gluten_free', 'no_wheat_gluten', 'no_gluten', 'no_wheat'],
  no_wheat: ['gluten_free', 'no_wheat_gluten', 'no_gluten', 'no_wheat'],
  dairy_free: ['dairy_free', 'no_cow_milk', 'no_milk_cheese_ok', 'no_dairy'],
  no_cow_milk: ['dairy_free', 'no_cow_milk', 'no_milk_cheese_ok', 'no_dairy'],
  no_milk_cheese_ok: ['dairy_free', 'no_cow_milk', 'no_milk_cheese_ok', 'no_dairy'],
  no_dairy: ['dairy_free', 'no_cow_milk', 'no_milk_cheese_ok', 'no_dairy'],
};

/**
 * Returns the subset of `userActiveCodes` that conflict with a recipe's
 * `recipeConflictingCodes` (or a single ingredient's `allergen_flag`).
 */
export function findConflictingUserRestrictions(
  recipeConflictingCodes: string[],
  userActiveCodes: string[]
): string[] {
  if (!recipeConflictingCodes?.length || !userActiveCodes?.length) {
    return [];
  }

  const normalizedRecipeSet = new Set(
    recipeConflictingCodes.map((c) => c.trim().toLowerCase()).filter(Boolean)
  );

  const matched: string[] = [];
  for (const rawUserCode of userActiveCodes) {
    const code = rawUserCode.trim().toLowerCase();
    if (!code) continue;

    const equivalents = RESTRICTION_EQUIVALENCE[code] ?? [code];
    const isPepperCustom =
      code.startsWith('custom_') && (code.includes('biber') || code.includes('pepper'));
    if (
      equivalents.some((eq) => normalizedRecipeSet.has(eq)) ||
      (isPepperCustom && normalizedRecipeSet.has('no_pepper'))
    ) {
      matched.push(rawUserCode);
    }
  }

  return matched;
}

/**
 * Formats a restriction code into either a translation key or raw custom label.
 */
export function formatRestrictionDisplay(
  rawCode: string,
  catalogLookup: Record<string, DietaryRestrictionDto>
): { code: string; displayText: string; isTranslated: boolean; isCustom: boolean } {
  const code = rawCode.trim();
  const normalized = code.toLowerCase();
  const entry = catalogLookup[code] || catalogLookup[normalized];

  if (normalized.startsWith('custom_')) {
    const label =
      entry?.description?.trim() ||
      normalized.replace(/^custom_/, '').replace(/_/g, ' ');
    return {
      code,
      displayText: label,
      isTranslated: false,
      isCustom: true,
    };
  }

  return {
    code,
    displayText: entry?.i18nKey || `ALLERGENS.${normalized.toUpperCase()}`,
    isTranslated: true,
    isCustom: false,
  };
}
