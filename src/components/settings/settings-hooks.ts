import { useAction } from 'convex/react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@convex/_generated/api';

export interface RecipeAccess {
  allowed: boolean;
  error?: string;
}

export interface FeatureUsage {
  current: number;
  limit: number | null;
}

export function useAutumnFeatures() {
  // Actions for Autumn feature checks
  const checkRecipeLimit = useAction(api.autumnFeatures.checkRecipeLimit);
  const checkAIChatAccess = useAction(api.autumnFeatures.checkAIChatAccess);
  const getRecipeUsage = useAction(api.autumnFeatures.getRecipeUsage);
  const getAIChatUsage = useAction(api.autumnFeatures.getAIChatUsage);

  // State for feature access and usage
  const [recipeAccess, setRecipeAccess] = useState<RecipeAccess | null>(null);
  const [aiChatAccess, setAiChatAccess] = useState<RecipeAccess | null>(null);
  const [recipeUsage, setRecipeUsage] = useState<FeatureUsage | null>(null);
  const [aiChatUsage, setAiChatUsage] = useState<FeatureUsage | null>(null);

  // Reload key to trigger refetch
  const [reloadKey, setReloadKey] = useState(0);

  // Load Autumn data with retry logic for auth race conditions
  useEffect(() => {
    const isMountedRef = { current: true };
    let retryCount = 0;
    const maxRetries = 5; // Increased retries to handle slower auth propagation
    const baseDelay = 300; // Start with 300ms

    const loadAutumnData = async (): Promise<void> => {
      // Early return if component unmounted before starting
      if (!isMountedRef.current) return;

      try {
        const [access, chatAccess, usage, chatUsage] = await Promise.all([
          checkRecipeLimit({}),
          checkAIChatAccess({}),
          getRecipeUsage({}),
          getAIChatUsage({}),
        ]);

        // Early return if component unmounted after async operations
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (!isMountedRef.current) return;

        // Check if any returned AUTH_PENDING error or null (for usage)
        const hasAuthPending =
          access.error === 'AUTH_PENDING' ||
          chatAccess.error === 'AUTH_PENDING' ||
          (usage === null && retryCount < maxRetries) ||
          (chatUsage === null && retryCount < maxRetries);

        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (hasAuthPending && retryCount < maxRetries && isMountedRef.current) {
          retryCount++;
          // Exponential backoff: 300ms, 600ms, 1200ms, 2400ms, 4800ms
          const delay = baseDelay * Math.pow(2, retryCount - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
          return loadAutumnData();
        }

        // Only set state if we got valid results (not AUTH_PENDING) and component is still mounted
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (isMountedRef.current) {
          if (access.error !== 'AUTH_PENDING') {
            setRecipeAccess(access);
          }
          if (chatAccess.error !== 'AUTH_PENDING') {
            setAiChatAccess(chatAccess);
          }
          if (usage !== null) {
            setRecipeUsage(usage);
          }
          if (chatUsage !== null) {
            setAiChatUsage(chatUsage);
          }
        }
      } catch (error) {
        // Early return if component unmounted
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (!isMountedRef.current) return;

        const errorMessage =
          error instanceof Error ? error.message : String(error);
        // Retry on auth errors
        if (
          (errorMessage.includes('No customer identifier') ||
            errorMessage.includes('Unauthenticated')) &&
          retryCount < maxRetries &&
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          isMountedRef.current
        ) {
          retryCount++;
          const delay = baseDelay * Math.pow(2, retryCount - 1);
          await new Promise((resolve) => setTimeout(resolve, delay));
          return loadAutumnData();
        }
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        if (isMountedRef.current) {
          console.error('Error loading Autumn data:', error);
        }
      }
    };

    loadAutumnData();

    // Cleanup: mark as unmounted
    return () => {
      isMountedRef.current = false;
    };
  }, [
    checkRecipeLimit,
    checkAIChatAccess,
    getRecipeUsage,
    getAIChatUsage,
    reloadKey,
  ]);

  // Expose refetch function
  const refetch = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  return {
    recipeAccess,
    aiChatAccess,
    recipeUsage,
    aiChatUsage,
    refetch,
  };
}
