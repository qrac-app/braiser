import { listUIMessages, syncStreams, vStreamArgs } from '@convex-dev/agent';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { api, components } from '../_generated/api';
import { action, query } from '../_generated/server';
import { authComponent } from '../auth';
import { autumn } from '../autumn';
import { recipeAgent } from './agent';
import { getAuthenticatedUserId, streamTextWithRetry } from './utils';

// Create a new recipe thread and send an initial message
export const createRecipeThread = action({
  args: {
    recipeId: v.id('recipes'),
    prompt: v.string(),
  },
  returns: v.object({
    threadId: v.string(),
  }),
  handler: async (ctx, args): Promise<{ threadId: string }> => {
    try {
      if (!args.prompt || args.prompt.trim().length === 0) {
        throw new Error('Prompt cannot be empty');
      }

      const userId = await getAuthenticatedUserId(ctx);

      // Check AI chat access before creating thread
      const { data: access, error: accessError } = await autumn.check(ctx, {
        featureId: 'ai_chat',
      });

      if (accessError || !access) {
        throw new Error(
          `Unable to verify AI chat access: ${accessError?.message || 'Unknown error'}`,
        );
      }

      if (!access.allowed) {
        throw new Error(
          'AI chat limit reached. Upgrade to Pro for unlimited AI messages.',
        );
      }

      // Create thread
      const result = await recipeAgent.createThread(ctx, {
        userId,
      });
      const threadId: string = result.threadId;
      const thread = result.thread;

      if (
        !threadId ||
        typeof threadId !== 'string' ||
        threadId.trim().length === 0
      ) {
        throw new Error('Invalid thread ID returned from chat creation.');
      }

      if (typeof thread.streamText !== 'function') {
        throw new Error('Invalid thread object returned from chat creation.');
      }

      // Include recipeId in a system note that agent understands but won't display
      // Format it so the agent knows to use this recipeId for all tool calls
      const userMessage = `[Recipe ID: ${args.recipeId} - use this for all tool calls]\n\n${args.prompt}`;

      // Stream text with retry logic
      // Note: streamText automatically adds the user message, so we don't need to add it explicitly
      try {
        await streamTextWithRetry(thread, userMessage);
      } catch (streamError) {
        console.error('streamText failed in createRecipeThread:', {
          userId,
          threadId,
          recipeId: args.recipeId,
          error:
            streamError instanceof Error
              ? streamError.message
              : String(streamError),
        });
        throw new Error('Failed to generate response. Please try again.');
      }

      // Link thread to recipe
      await ctx.runMutation(api.recipeThreads.createRecipeThread, {
        recipeId: args.recipeId,
        threadId,
      });

      // Track AI chat usage
      await autumn.track(ctx, {
        featureId: 'ai_chat',
        value: 1,
      });

      return { threadId };
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(
        'An unexpected error occurred while creating the recipe thread.',
      );
    }
  },
});

// Send a message to an existing recipe thread
export const sendRecipeMessage = action({
  args: {
    threadId: v.string(),
    recipeId: v.id('recipes'),
    prompt: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    try {
      if (
        !args.threadId ||
        typeof args.threadId !== 'string' ||
        args.threadId.trim().length === 0
      ) {
        throw new Error('Invalid thread ID.');
      }

      if (!args.prompt || args.prompt.trim().length === 0) {
        throw new Error('Prompt cannot be empty');
      }

      const userId = await getAuthenticatedUserId(ctx);

      // Check AI chat access before sending message
      const { data: access, error: accessError } = await autumn.check(ctx, {
        featureId: 'ai_chat',
      });

      if (accessError || !access) {
        throw new Error(
          `Unable to verify AI chat access: ${accessError?.message || 'Unknown error'}`,
        );
      }

      if (!access.allowed) {
        throw new Error(
          'AI chat limit reached. Upgrade to Pro for unlimited AI messages.',
        );
      }

      // Validate thread→recipe linkage before continuing
      const threadRecipe = await ctx.runQuery(
        api.recipeThreads.getRecipeForThread,
        {
          threadId: args.threadId,
        },
      );

      if (!threadRecipe) {
        throw new Error(`Thread ${args.threadId} is not linked to any recipe.`);
      }

      if (threadRecipe.recipeId !== args.recipeId) {
        throw new Error(
          `Thread ${args.threadId} is linked to recipe ${threadRecipe.recipeId}, but the request specified recipe ${args.recipeId}.`,
        );
      }

      // Continue thread
      const { thread } = await recipeAgent.continueThread(ctx, {
        threadId: args.threadId,
        userId,
      });

      if (typeof thread.streamText !== 'function') {
        throw new Error('Invalid thread object returned.');
      }

      // Include recipeId in a system note that agent understands but won't display
      // Format it so the agent knows to use this recipeId for all tool calls
      const userMessage = `[Recipe ID: ${args.recipeId} - use this for all tool calls]\n\n${args.prompt}`;

      // Stream text with retry logic
      // Note: streamText automatically adds the user message, so we don't need to add it explicitly
      try {
        await streamTextWithRetry(thread, userMessage);
      } catch (streamError) {
        console.error('streamText failed in sendRecipeMessage:', {
          userId,
          threadId: args.threadId,
          recipeId: args.recipeId,
          error:
            streamError instanceof Error
              ? streamError.message
              : String(streamError),
        });
        throw new Error('Failed to generate response. Please try again.');
      }

      // Update last message timestamp
      await ctx.runMutation(api.recipeThreads.updateThreadLastMessage, {
        threadId: args.threadId,
      });

      // Track AI chat usage
      await autumn.track(ctx, {
        featureId: 'ai_chat',
        value: 1,
      });

      return null;
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(
        'An unexpected error occurred while sending the message.',
      );
    }
  },
});

// Get messages for a recipe thread
export const getRecipeThreadMessages = query({
  args: {
    threadId: v.string(),
    paginationOpts: paginationOptsValidator,
    streamArgs: vStreamArgs,
  },
  returns: v.any(),
  handler: async (ctx, args) => {
    const authUser = await authComponent.getAuthUser(ctx);
    if (!authUser._id) {
      throw new Error('Invalid user session. Please log in again.');
    }
    const userId = authUser._id;

    // Load thread record to check authorization
    const thread = await ctx.runQuery(components.agent.threads.getThread, {
      threadId: args.threadId,
    });

    if (!thread) {
      throw new Error('Thread not found.');
    }

    if (!thread.userId || thread.userId !== userId) {
      throw new Error(
        'Unauthorized: You do not have permission to access this thread.',
      );
    }

    // Fetch messages and streams
    // Note: syncStreams may emit warnings about "Tool result without preceding tool call"
    // when tool calls happen in rapid succession. This is a known framework limitation
    // and is handled gracefully - tool results are still added correctly.
    const paginated = await listUIMessages(ctx, components.agent, {
      threadId: args.threadId,
      paginationOpts: args.paginationOpts,
    });
    const streams = await syncStreams(ctx, components.agent, args);
    return { ...paginated, streams };
  },
});
