import { google } from '@ai-sdk/google';
import { listUIMessages, syncStreams, vStreamArgs } from '@convex-dev/agent';
import Firecrawl from '@mendable/firecrawl-js';
import { generateObject } from 'ai';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { api, components, internal } from '../_generated/api';
import { action, query } from '../_generated/server';
import { authComponent } from '../auth';
import { recipeAgent } from './agent';
import { extractedRecipeSchema } from './schemas';
import {
  getAuthenticatedUserId,
  hasRecipeContent,
  streamTextWithRetry,
} from './utils';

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

// Scrape recipe from URL using Firecrawl
export const scrapeRecipeFromUrl = action({
  args: {
    recipeId: v.id('recipes'),
    url: v.string(),
  },
  returns: v.object({
    threadId: v.string(),
  }),
  handler: async (ctx, args): Promise<{ threadId: string }> => {
    try {
      // Authentication is checked by getAuthenticatedUserId (throws if not authenticated)
      // Edit permission is checked by updateRecipeMetadata mutation called later
      await getAuthenticatedUserId(ctx);

      // Validate URL format
      try {
        new URL(args.url);
      } catch {
        throw new Error('Invalid URL format');
      }

      // Check if recipe exists and user has permission
      const recipe = await ctx.runQuery(api.recipes.getRecipe, {
        recipeId: args.recipeId,
      });

      if (!recipe) {
        throw new Error('Recipe not found');
      }

      // Check if recipe is new (has no ingredients or steps)
      const currentVersion = await ctx.runQuery(api.recipes.getCurrentVersion, {
        recipeId: args.recipeId,
      });

      const hasContent =
        (currentVersion?.ingredients.length ?? 0) > 0 ||
        (currentVersion?.steps.length ?? 0) > 0;

      if (hasContent) {
        throw new Error(
          'Scraping is only available for new recipes that have not been started',
        );
      }

      // Get Firecrawl API key from environment
      const apiKey = process.env.FIRECRAWL_API_KEY;
      if (!apiKey) {
        throw new Error('Firecrawl API key is not configured');
      }

      // Initialize Firecrawl
      const firecrawl = new Firecrawl({ apiKey });

      // Scrape the URL
      let scrapeResult;
      try {
        scrapeResult = await firecrawl.scrapeUrl(args.url, {
          formats: ['markdown'],
        });
      } catch (error) {
        console.error('Error scraping URL:', error);
        throw new Error('Failed to scrape content from URL');
      }

      // Check if the response has markdown content
      if (!('markdown' in scrapeResult)) {
        throw new Error(
          'Failed to scrape content from URL: No markdown content in response',
        );
      }

      const markdownContent = scrapeResult.markdown;
      if (!markdownContent || markdownContent.trim().length === 0) {
        throw new Error(
          'Failed to scrape content from URL: Markdown content is empty',
        );
      }

      // Pre-validation guardrail: Check if content contains a recipe using LLM
      const isRecipe = await hasRecipeContent(markdownContent);
      if (!isRecipe) {
        throw new Error(
          'No recipe content found on this page. Please provide a URL that contains a recipe with ingredients and cooking instructions.',
        );
      }

      // Store the source URL in the recipe
      await ctx.runMutation(api.recipes.updateRecipeMetadata, {
        recipeId: args.recipeId,
        sourceUrl: args.url,
      });

      // Truncate scraped content to avoid token limits and unnecessary data
      // Most recipes are well under 15000 characters, but web pages can have lots of extra content
      const maxContentLength = 15000;
      const truncatedContent =
        markdownContent.length > maxContentLength
          ? markdownContent.substring(0, maxContentLength) +
            '\n\n[... content truncated ...]'
          : markdownContent;

      // Use generateObject with structured output to extract recipe data
      const model = google('gemini-2.0-flash-lite');
      const extractionResult = await generateObject({
        model,
        schema: extractedRecipeSchema,
        prompt: `Extract the recipe information from the following scraped content. Extract all ingredients with amounts and units, all cooking steps, recipe metadata (servings, prep time, cook time as numbers in minutes), and any available title, description, tags, cuisine, or difficulty level.

Scraped content:
${truncatedContent}`,
      });

      const extracted = extractionResult.object;

      // Convert extracted recipe to proposal operations
      const operations: Array<{
        type: 'add';
        target: 'ingredient' | 'step' | 'metadata';
        position?: number;
        data: any;
      }> = [];

      // Add ingredients
      extracted.ingredients.forEach((ing, index) => {
        operations.push({
          type: 'add',
          target: 'ingredient',
          position: (index + 1) * 100, // 100, 200, 300, etc.
          data: {
            id: `ing-${index}-${Date.now()}`,
            name: ing.name,
            amount: ing.amount,
            unit: ing.unit,
          },
        });
      });

      // Add steps
      extracted.steps.forEach((step, index) => {
        operations.push({
          type: 'add',
          target: 'step',
          position: (index + 1) * 100, // 100, 200, 300, etc.
          data: {
            id: `step-${index}-${Date.now()}`,
            content: step,
          },
        });
      });

      // Add version metadata if present
      if (extracted.versionMetadata) {
        operations.push({
          type: 'add',
          target: 'metadata',
          data: extracted.versionMetadata,
        });
      }

      // Create thread for the conversation
      const userId = await getAuthenticatedUserId(ctx);
      const threadResult = await recipeAgent.createThread(ctx, {
        userId,
      });
      const threadId = threadResult.threadId;

      // Create proposal with extracted data
      await ctx.runMutation(internal.proposals.createProposalForAgent, {
        recipeId: args.recipeId,
        threadId,
        agentMessageId: undefined,
        category: 'mixed',
        operations,
        description: `Extracted recipe from ${args.url}`,
      });

      // Update recipe title if extracted
      if (extracted.title && extracted.title.trim()) {
        await ctx.runMutation(api.recipes.updateRecipeMetadata, {
          recipeId: args.recipeId,
          title: extracted.title,
        });
      }

      // Update recipe description and recipe-level metadata if extracted
      if (extracted.description || extracted.recipeMetadata) {
        await ctx.runMutation(api.recipes.updateRecipeMetadata, {
          recipeId: args.recipeId,
          description: extracted.description,
          metadata: extracted.recipeMetadata,
        });
      }

      // Link thread to recipe
      await ctx.runMutation(api.recipeThreads.createRecipeThread, {
        recipeId: args.recipeId,
        threadId,
      });

      return { threadId };
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(
        'An unexpected error occurred while scraping the recipe.',
      );
    }
  },
});
