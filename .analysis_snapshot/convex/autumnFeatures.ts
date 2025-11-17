import { v } from 'convex/values';
import { action, mutation } from './_generated/server';
import { autumn } from './autumn';

/**
 * Normalizes the access object from autumn.check() to handle unlimited features.
 * If the usage limit is null, undefined, Infinity, 'inf', or 'Infinity',
 * the feature is considered unlimited and allowed is set to true.
 *
 * @param access - The access data object from autumn.check()
 * @returns A normalized access object with allowed properly set for unlimited features
 */
export function normalizeAutumnAccess(access: {
  allowed: boolean;
  usage?: unknown;
}): { allowed: boolean } {
  // Check if feature is unlimited based on usage limit
  // If limit is null, Infinity, or "inf", the feature is unlimited
  // This handles cases where Autumn check might not properly recognize unlimited features
  const usage = access.usage;
  if (usage && typeof usage === 'object') {
    const limit = (usage as any).limit;
    // If limit is null, undefined, Infinity, or the string "inf", feature is unlimited
    if (
      limit === null ||
      limit === undefined ||
      limit === Infinity ||
      limit === 'inf' ||
      limit === 'Infinity'
    ) {
      return { allowed: true };
    }
  }

  return {
    allowed: access.allowed,
  };
}

/**
 * Check if user can create more recipes
 */
export const checkRecipeLimit = action({
  args: {},
  returns: v.object({
    allowed: v.boolean(),
    error: v.optional(v.string()),
  }),
  handler: async (ctx) => {
    try {
      const { data, error } = await autumn.check(ctx, {
        featureId: 'recipe_limit',
      });

      if (error || !data) {
        // Check if it's an authentication error (customer identifier not found)
        const errorMessage = error?.message || '';
        if (
          errorMessage.includes('No customer identifier') ||
          errorMessage.includes('Unauthenticated')
        ) {
          // Return a special error code that indicates auth is pending
          return { allowed: false, error: 'AUTH_PENDING' };
        }
        console.error('Error checking recipe limit:', error);
        return { allowed: false, error: error?.message || 'Unknown error' };
      }

      // Normalize access to handle unlimited features
      const normalized = normalizeAutumnAccess(data);
      return {
        allowed: normalized.allowed,
      };
    } catch (error) {
      // Catch any unhandled errors (like from identify function)
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('No customer identifier') ||
        errorMessage.includes('Unauthenticated')
      ) {
        return { allowed: false, error: 'AUTH_PENDING' };
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Check if user can send AI chat messages
 */
export const checkAIChatAccess = action({
  args: {},
  returns: v.object({
    allowed: v.boolean(),
    error: v.optional(v.string()),
  }),
  handler: async (ctx) => {
    try {
      const { data, error } = await autumn.check(ctx, {
        featureId: 'ai_chat',
      });

      if (error || !data) {
        // Check if it's an authentication error (customer identifier not found)
        const errorMessage = error?.message || '';
        if (
          errorMessage.includes('No customer identifier') ||
          errorMessage.includes('Unauthenticated')
        ) {
          // Return a special error code that indicates auth is pending
          return { allowed: false, error: 'AUTH_PENDING' };
        }
        console.error('Error checking AI chat access:', error);
        return { allowed: false, error: error?.message || 'Unknown error' };
      }

      // Normalize access to handle unlimited features
      const normalized = normalizeAutumnAccess(data);
      return {
        allowed: normalized.allowed,
      };
    } catch (error) {
      // Catch any unhandled errors (like from identify function)
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('No customer identifier') ||
        errorMessage.includes('Unauthenticated')
      ) {
        return { allowed: false, error: 'AUTH_PENDING' };
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get current recipe usage
 * Note: Usage information is available from checkRecipeLimit result
 */
export const getRecipeUsage = action({
  args: {},
  returns: v.union(
    v.object({
      current: v.number(),
      limit: v.union(v.number(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx) => {
    try {
      // Get usage from check result
      const checkResult = await autumn.check(ctx, {
        featureId: 'recipe_limit',
      });

      if (checkResult.error || !checkResult.data) {
        // Check if it's an authentication error
        const errorMessage = checkResult.error?.message || '';
        if (
          errorMessage.includes('No customer identifier') ||
          errorMessage.includes('Unauthenticated')
        ) {
          // Return null to indicate auth is pending (will be retried)
          return null;
        }
        return null;
      }

      // Return usage if available in check result
      const usage = checkResult.data.usage;
      if (usage && typeof usage === 'object') {
        const limit = (usage as any).limit;
        // Normalize Infinity, "inf", or "Infinity" strings to null for unlimited features
        const normalizedLimit =
          limit === null ||
          limit === undefined ||
          limit === Infinity ||
          limit === 'inf' ||
          limit === 'Infinity'
            ? null
            : limit;
        return {
          current: (usage as any).current ?? 0,
          limit: normalizedLimit,
        };
      }
      // If usage is a number or other type, return null
      return null;
    } catch (error) {
      // Catch any unhandled errors (like from identify function)
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('No customer identifier') ||
        errorMessage.includes('Unauthenticated')
      ) {
        // Return null to indicate auth is pending (will be retried)
        return null;
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get current AI chat usage
 * Note: Usage information is available from checkAIChatAccess result
 */
export const getAIChatUsage = action({
  args: {},
  returns: v.union(
    v.object({
      current: v.number(),
      limit: v.union(v.number(), v.null()),
    }),
    v.null(),
  ),
  handler: async (ctx) => {
    try {
      // Get usage from check result
      const checkResult = await autumn.check(ctx, {
        featureId: 'ai_chat',
      });

      if (checkResult.error || !checkResult.data) {
        // Check if it's an authentication error
        const errorMessage = checkResult.error?.message || '';
        if (
          errorMessage.includes('No customer identifier') ||
          errorMessage.includes('Unauthenticated')
        ) {
          // Return null to indicate auth is pending (will be retried)
          return null;
        }
        return null;
      }

      // Return usage if available in check result
      const usage = checkResult.data.usage;
      if (usage && typeof usage === 'object') {
        const limit = (usage as any).limit;
        // Normalize Infinity, "inf", or "Infinity" strings (case-insensitive) to null for unlimited features
        // Ensure we return either a finite number or null
        let normalizedLimit: number | null = null;
        if (limit !== null && limit !== undefined) {
          if (typeof limit === 'number') {
            // If it's a number, check if it's finite (not Infinity)
            normalizedLimit = Number.isFinite(limit) ? limit : null;
          } else if (typeof limit === 'string') {
            // Case-insensitive check for 'inf' or 'Infinity' strings
            const lowerLimit = limit.toLowerCase().trim();
            if (lowerLimit === 'inf' || lowerLimit === 'infinity') {
              normalizedLimit = null;
            } else {
              // Try to parse as a number, only accept if it's a finite number
              const parsed = Number(limit);
              normalizedLimit = Number.isFinite(parsed) ? parsed : null;
            }
          }
        }
        return {
          current: (usage as any).current ?? 0,
          limit: normalizedLimit,
        };
      }
      // If usage is a number or other type, return null
      return null;
    } catch (error) {
      // Catch any unhandled errors (like from identify function)
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('No customer identifier') ||
        errorMessage.includes('Unauthenticated')
      ) {
        // Return null to indicate auth is pending (will be retried)
        return null;
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Track recipe creation
 */
export const trackRecipeCreation = mutation({
  args: {},
  handler: async (ctx) => {
    const { data, error } = await autumn.track(ctx, {
      featureId: 'recipe_limit',
      value: 1,
    });

    if (error) {
      console.error('Error tracking recipe creation:', error);
      return { success: false, error: error.message };
    }

    return { success: true, usage: data };
  },
});
