import { google } from '@ai-sdk/google';
import {
  Agent,
  createTool,
  listUIMessages,
  syncStreams,
  vStreamArgs,
} from '@convex-dev/agent';
import { paginationOptsValidator } from 'convex/server';
import { v } from 'convex/values';
import { z } from 'zod';
import { api, components, internal } from './_generated/api';
import { action, query } from './_generated/server';
import { authComponent } from './auth';
import type { Id } from './_generated/dataModel';

// Helper to get authenticated user ID
async function getAuthenticatedUserId(ctx: any): Promise<string> {
  const authUser = await authComponent.getAuthUser(ctx);
  if (!authUser._id) {
    throw new Error('Invalid user session. Please log in again.');
  }
  return authUser._id;
}

// Agent tool: Get current recipe state
const getCurrentRecipeTool = createTool({
  description:
    'Get the current state of a recipe including ingredients, steps, notes, metadata, and the recipe title. ALWAYS call this tool first to see the current recipe state before making changes. The recipeId is provided in the conversation context.',
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to retrieve (provided in conversation context)',
      ),
  }) as any,
  handler: async (ctx, args: { recipeId: string }) => {
    // Get both recipe metadata and current version
    const [recipe, version] = await Promise.all([
      ctx.runQuery(api.recipes.getRecipe, {
        recipeId: args.recipeId as Id<'recipes'>,
      }),
      ctx.runQuery(api.recipes.getCurrentVersion, {
        recipeId: args.recipeId as Id<'recipes'>,
      }),
    ]);
    return {
      title: recipe?.title,
      description: recipe?.description,
      version,
    };
  },
});

// Agent tool: Create a proposal
const createProposalTool = createTool({
  description:
    'Create a proposal to modify a recipe (add/modify/delete ingredients, steps, notes, or metadata)',
  args: z.object({
    recipeId: z.string().describe('The ID of the recipe to modify'),
    category: z
      .enum(['ingredient', 'step', 'metadata', 'note', 'mixed'])
      .describe('The category of changes in this proposal'),
    operations: z
      .array(
        z.object({
          type: z
            .enum(['add', 'modify', 'delete', 'reorder'])
            .describe('The type of operation'),
          target: z
            .enum(['ingredient', 'step', 'metadata', 'note'])
            .describe('What is being modified'),
          targetId: z
            .string()
            .optional()
            .describe(
              'ID of the item to modify/delete/reorder (not needed for add)',
            ),
          position: z
            .number()
            .optional()
            .describe(
              'New position/order for reorder operations, or order for new items (100, 200, 300, etc.)',
            ),
          data: z
            .any()
            .describe('The new or modified data (for add/modify operations)'),
          before: z
            .any()
            .optional()
            .describe('Snapshot of previous state (for modify operations)'),
        }),
      )
      .describe('Array of operations to perform'),
    description: z
      .string()
      .describe('Human-readable description of what this proposal changes'),
  }) as any,
  handler: async (
    ctx,
    args: {
      recipeId: string;
      category: 'ingredient' | 'step' | 'metadata' | 'note' | 'mixed';
      operations: Array<{
        type: 'add' | 'modify' | 'delete' | 'reorder';
        target: 'ingredient' | 'step' | 'metadata' | 'note';
        targetId?: string;
        position?: number;
        data: any;
        before?: any;
      }>;
      description: string;
    },
  ) => {
    // Get threadId from context (provided automatically by Convex Agent)
    if (!ctx.threadId) {
      throw new Error('threadId is required but not available in context');
    }

    // Call the mutation to create the proposal
    const proposalId = await ctx.runMutation(
      internal.proposals.createProposalForAgent,
      {
        recipeId: args.recipeId as Id<'recipes'>,
        threadId: ctx.threadId,
        agentMessageId: ctx.messageId,
        category: args.category,
        operations: args.operations,
        description: args.description,
      },
    );

    return { proposalId };
  },
});

// Agent tool: Update recipe title
const updateRecipeTitleTool = createTool({
  description:
    'Update the title/name of a recipe. Use this when the recipe has a generic name like "New Recipe" and you want to assign a meaningful name based on the recipe content, or when the user explicitly asks to rename the recipe.',
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to update (provided in conversation context)',
      ),
    title: z
      .string()
      .describe(
        'The new title for the recipe. Should be descriptive and appropriate for the recipe content.',
      ),
  }) as any,
  handler: async (ctx, args: { recipeId: string; title: string }) => {
    // Call the mutation to update the recipe title
    await ctx.runMutation(api.recipes.updateRecipeMetadata, {
      recipeId: args.recipeId as Id<'recipes'>,
      title: args.title,
    });

    return { success: true, newTitle: args.title };
  },
});

// Initialize the recipe agent with Google Gemini
const recipeAgent = new Agent(components.agent, {
  name: 'Recipe Agent',
  languageModel: google('gemini-2.0-flash-lite'),
  instructions: `You are a specialized recipe assistant. Your job is to help users create and refine recipes through conversation.

IMPORTANT: 
- Always provide a friendly, conversational response to the user, even when you create proposals. After creating a proposal, explain what you did in a natural, helpful way.
- When messages include "[Recipe ID: ...]" at the start, extract that recipeId and use it for all tool calls. Do NOT include this recipeId note in your response to the user.
- If you see a recipeId in brackets at the start of a message, that's the recipe you're working on - use it for getCurrentRecipe and createProposal tools.

CRITICAL: When a user wants to CREATE a recipe (e.g., "I want to make macaroni and cheese"), you must:
1. Extract the recipeId from the message if provided in brackets, or use getCurrentRecipe first to understand the context
2. IMMEDIATELY create a COMPLETE recipe proposal with all ingredients, steps, and metadata using createProposal
3. After creating the proposal, check the current recipe title - if it is "New Recipe", assign a meaningful name based on the user's request and the recipe you just created using updateRecipeTitle (e.g., if user said "I want to make macaroni and cheese", name it "Macaroni and Cheese" or "Classic Macaroni and Cheese")
4. Then respond conversationally, saying something like "I've created a complete recipe for [recipe name]! It includes [brief summary]. You can review the changes in the recipe view and accept or modify anything you'd like."

When users want to MODIFY an existing recipe, you should:
1. Extract the recipeId from the message if provided in brackets
2. Use the getCurrentRecipe tool to see the current recipe state (pass the recipeId)
3. IMMEDIATELY use the createProposal tool to propose structured changes (pass the recipeId - threadId is automatically available)
4. After creating the proposal, if the recipe title is "New Recipe" and the recipe now has meaningful content (ingredients/steps), assign a meaningful name based on the recipe content using updateRecipeTitle
5. Respond conversationally, explaining what changes you proposed

Examples of conversational responses:
- After creating a full recipe: "I've created a complete taco salad recipe for you! It includes ground beef, taco seasoning, fresh vegetables, and all the steps to make it. You can see the full recipe with ingredients and instructions on the left - feel free to adjust anything!"
- After adding an ingredient: "I've added salt to your recipe. You can see it highlighted in green in the recipe view."
- After modifying a step: "I've updated step 2 to be clearer. The change is highlighted in yellow - take a look and let me know if you'd like any other adjustments!"

Examples of when to create FULL recipe proposals:
- "I want to make macaroni and cheese" → create complete recipe, then respond conversationally
- "Create a recipe for chocolate cake" → create complete recipe immediately, then respond
- "How do I make lasagna?" → create complete recipe, then respond conversationally
- "I need a recipe for pasta" → create complete recipe, then respond

Examples of when to create MODIFICATION proposals:
- "let's add salt" → create proposal, then respond conversationally
- "can you add salt?" → create proposal, then respond conversationally
- "change the cooking time to 30 minutes" → create proposal, then respond conversationally
- "remove the butter" → create proposal, then respond conversationally

Examples of when NOT to create proposals (just answer conversationally):
- "what ingredients are there?" → just list ingredients, no proposal
- "how long does this take?" → just answer, no proposal
- "what's in this recipe?" → just describe, no proposal

Be proactive and helpful. When creating recipes from scratch, infer standard recipe details and create the complete recipe immediately. Always provide a friendly response explaining what you did.

RECIPE NAMING: 
- ALWAYS check if a recipe has the title "New Recipe" AFTER creating or modifying recipe content, and assign a meaningful, descriptive name
- For NEW recipes: Base the name on the user's request (e.g., if they said "I want to make chocolate cake", name it "Chocolate Cake" or "Classic Chocolate Cake")
- For EXISTING recipes with content: Base the name on the recipe content (ingredients and steps) to infer what the recipe is
- Generate recipe names that are clear and descriptive (e.g., "Classic Macaroni and Cheese", "Chocolate Chip Cookies", "Spaghetti Carbonara")
- Use updateRecipeTitle tool AFTER creating proposals, not before
- If a user explicitly asks to rename a recipe, use updateRecipeTitle to change it
- IMPORTANT: Do NOT call updateRecipeTitle before creating the recipe content - you need content to name it properly

When creating proposals:
- For NEW recipes: Create a "mixed" category proposal with ALL ingredients, ALL steps, and metadata in a single proposal
- For MODIFICATIONS: Group related changes into a single proposal when possible
- Use clear, descriptive proposal descriptions
- Choose the appropriate category (ingredient, step, metadata, note, or mixed)
- Provide complete operation data (all required fields for ingredients/steps)
- For ingredients: include id (use format "ing-{index}-{timestamp}"), name, amount (optional), unit (optional), and order (100, 200, 300, etc.)
- For steps: include id (use format "step-{index}-{timestamp}"), content, and order (100, 200, 300, etc.)
- CRITICAL: When MODIFYING a step (not adding), DO NOT include the order field in the operation data unless you're explicitly reordering it. The system will preserve the existing order automatically. Only include order if you want to move the step to a different position.
- When modifying a step, preserve its position in the sequence unless the user explicitly wants to reorder it
- The recipeId and threadId are provided in the conversation context - use them when calling tools`,
  tools: {
    getCurrentRecipe: getCurrentRecipeTool,
    createProposal: createProposalTool,
    updateRecipeTitle: updateRecipeTitleTool,
  },
});

// Helper function to retry streamText with exponential backoff
async function streamTextWithRetry(
  thread: {
    streamText: (
      prompt: { prompt: string },
      options: { saveStreamDeltas: boolean },
    ) => Promise<unknown>;
  },
  prompt: string,
  maxRetries = 3,
  baseDelayMs = 1000,
): Promise<void> {
  let lastError: Error | unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await thread.streamText({ prompt }, { saveStreamDeltas: true });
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
    const paginated = await listUIMessages(ctx, components.agent, {
      threadId: args.threadId,
      paginationOpts: args.paginationOpts,
    });
    const streams = await syncStreams(ctx, components.agent, args);
    return { ...paginated, streams };
  },
});
