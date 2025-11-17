import { google } from '@ai-sdk/google';
import { generateText } from 'ai';
import { authComponent } from '../auth';
import { autumn } from '../autumn';
import { normalizeAutumnAccess } from '../autumnFeatures';

/**
 * Get authenticated auth user ID (for actions).
 *
 * Actions don't have database access, so this returns the auth user ID directly
 * as a string, rather than looking up the user in the users table.
 *
 * For queries and mutations, use getAuthenticatedUserId from authUtils.ts instead,
 * which returns the user's ID from the users table.
 */
export async function getAuthenticatedAuthUserId(ctx: any): Promise<string> {
  const authUser = await authComponent.getAuthUser(ctx);
  if (!authUser._id) {
    throw new Error('Invalid user session. Please log in again.');
  }
  return authUser._id;
}

// Helper function to retry streamText with exponential backoff
export async function streamTextWithRetry(
  thread: {
    streamText: (
      prompt: { prompt: string },
      options: { saveStreamDeltas: boolean; maxSteps?: number },
    ) => Promise<unknown>;
  },
  prompt: string,
  maxRetries = 3,
  baseDelayMs = 1000,
): Promise<void> {
  let lastError: Error | unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      // Set maxSteps to allow multiple tool call rounds including goal state loops
      // Flow: classifyPrompt -> getCurrentRecipe -> checkProposalGoalState -> (create/update tools) -> checkProposalGoalState -> response
      // May need multiple iterations to achieve goal state, so 15 steps provides sufficient headroom
      await thread.streamText(
        { prompt },
        { saveStreamDeltas: true, maxSteps: 15 },
      );
      return;
    } catch (error) {
      lastError = error;

      if (attempt === maxRetries) {
        break;
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt);
      const isTransientError =
        error instanceof Error &&
        (error.message.includes('network') ||
          error.message.includes('timeout') ||
          error.message.includes('rate limit') ||
          error.message.includes('503') ||
          error.message.includes('429') ||
          error.message.includes('ECONNRESET') ||
          error.message.includes('ETIMEDOUT'));

      if (isTransientError) {
        console.log(
          `streamText attempt ${attempt + 1} failed, retrying in ${delayMs}ms:`,
          error instanceof Error ? error.message : String(error),
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        break;
      }
    }
  }

  throw lastError;
}

// Helper function to check if content contains a recipe using LLM
export async function hasRecipeContent(content: string): Promise<boolean> {
  const model = google('gemini-2.0-flash-lite');

  // Truncate content if too long to avoid token limits
  const truncatedContent =
    content.length > 5000 ? content.substring(0, 5000) + '...' : content;

  try {
    const result = await generateText({
      model,
      prompt: `Does the following content contain a complete recipe with ingredients and cooking instructions? 

Respond with ONLY "1" if yes, or "0" if no.

Content:
${truncatedContent}`,
    });

    const response = result.text.trim();
    return response === '1';
  } catch (error) {
    // If LLM check fails, default to allowing it through (let the agent decide)
    console.error('Error checking recipe content with LLM:', error);
    return true;
  }
}

/**
 * Ensures the user has access to AI chat feature via Autumn.
 * Throws an error if access check fails or access is not allowed.
 * Logs failures for debugging Autumn connectivity or configuration issues.
 */
export async function ensureAIChatAccess(ctx: any): Promise<void> {
  const { data: access, error: accessError } = await autumn.check(ctx, {
    featureId: 'ai_chat',
  });

  if (accessError || !access) {
    const errorMessage = `Unable to verify AI chat access: ${accessError?.message || 'Unknown error'}`;
    console.error('Autumn AI chat access check failed:', {
      error: accessError,
      hasAccess: !!access,
      errorMessage: accessError?.message,
    });
    throw new Error(errorMessage);
  }

  // Normalize access to handle unlimited features
  const normalized = normalizeAutumnAccess(access);
  if (!normalized.allowed) {
    throw new Error(
      'AI chat limit reached. Upgrade to Pro for unlimited AI messages.',
    );
  }
}

/**
 * Tracks AI chat usage via Autumn.
 * Records usage for quota enforcement after successful operations.
 */
export async function trackAIChatUsage(ctx: any): Promise<void> {
  await autumn.track(ctx, {
    featureId: 'ai_chat',
    value: 1,
  });
}
