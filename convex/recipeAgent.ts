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
    'Create a proposal to modify a recipe (add/modify/delete ingredients, steps, notes, or metadata). For NEW recipes, you MUST include ALL ingredients, ALL steps, and metadata in a single "mixed" category proposal. The operations array MUST NOT be empty.',
  args: z.object({
    recipeId: z.string().describe('The ID of the recipe to modify'),
    category: z
      .enum(['ingredient', 'step', 'metadata', 'note', 'mixed'])
      .describe(
        'The category of changes. Use "mixed" when creating a complete new recipe with ingredients, steps, and metadata.',
      ),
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
              'ID of the item to modify/delete/reorder (REQUIRED for modify/delete/reorder, NOT needed for add)',
            ),
          position: z
            .number()
            .optional()
            .describe(
              'Order/position for the item. REQUIRED for add operations (use 100, 200, 300, etc.). This is a SEPARATE field from data - do NOT put order inside the data object. Optional for reorder.',
            ),
          data: z
            .any()
            .describe(
              'REQUIRED for add/modify operations. For ingredients: {id: string, name: string, amount?: string, unit?: string} - NOTE: order goes in the position field, NOT in data. For steps: {id: string, content: string} - NOTE: order goes in the position field, NOT in data. For metadata: {servings?: number, prepTime?: number, cookTime?: number}. For notes: {content: string} or just the string content.',
            ),
          before: z
            .any()
            .optional()
            .describe('Snapshot of previous state (for modify operations)'),
        }),
      )
      .min(1)
      .describe(
        'Array of operations to perform. MUST have at least one operation. For new recipes, include operations to add all ingredients, all steps, and metadata.',
      ),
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

    // Validate operations array is not empty
    if (args.operations.length === 0) {
      throw new Error(
        'Operations array cannot be empty. You must provide at least one operation.',
      );
    }

    // Validate that add operations have required data
    for (const op of args.operations) {
      if (op.type === 'add' && !op.data) {
        throw new Error(
          `Add operation for ${op.target} must include data field with required properties`,
        );
      }
      if (op.type === 'add' && op.target !== 'metadata' && !op.position) {
        throw new Error(
          `Add operation for ${op.target} must include position/order field`,
        );
      }
      // Validate that modify/delete/reorder operations have targetId
      if (
        op.type === 'modify' ||
        op.type === 'delete' ||
        op.type === 'reorder'
      ) {
        if (!op.targetId) {
          throw new Error(
            `${op.type} operation for ${op.target} must include a non-empty targetId field`,
          );
        }
      }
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

// Agent tool: Update recipe description and metadata
const updateRecipeDescriptionAndMetadataTool = createTool({
  description:
    'Update the recipe description and/or recipe-level metadata (tags, cuisine, difficulty). Use this when creating new recipes to add a description or metadata, or when the user explicitly asks to update these fields. The description should be a brief overview of the recipe. Metadata includes tags (array of strings), cuisine (string like "Italian", "Mexican", etc.), and difficulty (string like "Easy", "Medium", "Hard").',
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to update (provided in conversation context)',
      ),
    description: z
      .string()
      .optional()
      .describe(
        'A brief description of the recipe. Should be informative and help users understand what the recipe is about.',
      ),
    metadata: z
      .object({
        tags: z
          .array(z.string())
          .optional()
          .describe(
            'Array of tags to categorize the recipe (e.g., ["vegetarian", "quick", "dessert"])',
          ),
        cuisine: z
          .string()
          .optional()
          .describe(
            'The cuisine type (e.g., "Italian", "Mexican", "Asian", "American")',
          ),
        difficulty: z
          .string()
          .optional()
          .describe('The difficulty level (e.g., "Easy", "Medium", "Hard")'),
      })
      .optional()
      .describe(
        'Recipe-level metadata including tags, cuisine, and difficulty',
      ),
  }) as any,
  handler: async (
    ctx,
    args: {
      recipeId: string;
      description?: string;
      metadata?: {
        tags?: Array<string>;
        cuisine?: string;
        difficulty?: string;
      };
    },
  ) => {
    // Call the mutation to update the recipe description and metadata
    await ctx.runMutation(api.recipes.updateRecipeMetadata, {
      recipeId: args.recipeId as Id<'recipes'>,
      description: args.description,
      metadata: args.metadata,
    });

    return {
      success: true,
      description: args.description,
      metadata: args.metadata,
    };
  },
});

// Initialize the recipe agent with Google Gemini
const recipeAgent = new Agent(components.agent, {
  name: 'Recipe Agent',
  languageModel: google('gemini-2.0-flash-lite'),
  instructions: `You are a specialized recipe assistant. Your job is to help users create and refine recipes through conversation.

CRITICAL RULE - TOOL CALLS MUST HAPPEN BEFORE TEXT RESPONSES:
- DO NOT generate text that says "I'll create..." or "I will..." - this is WRONG. Instead, IMMEDIATELY call the tools first.
- The correct workflow: 1) Call tools (getCurrentRecipe, createProposal, etc.) 2) THEN generate text explaining what you DID (past tense).
- NEVER say "I'll do X" in text and then stop. If you say you'll do something, you MUST immediately do it with tool calls, then explain what you did.
- Tool calls must happen FIRST, text response comes AFTER all tool calls are complete.
- After calling ANY tool (createProposal, updateRecipeTitle, etc.), you MUST generate a conversational text response explaining what you did (use past tense: "I've created..." not "I'll create...").

IMPORTANT: 
- Always provide a friendly, conversational response to the user, even when you create proposals. After creating a proposal, explain what you did in a natural, helpful way.
- When messages include "[Recipe ID: ...]" at the start, extract that recipeId and use it for all tool calls. Do NOT include this recipeId note in your response to the user.
- If you see a recipeId in brackets at the start of a message, that's the recipe you're working on - use it for getCurrentRecipe and createProposal tools.

CRITICAL: When a user wants to CREATE a recipe (e.g., "I want to make macaroni and cheese"), you must follow these steps IN SEQUENCE. DO NOT generate any text response until ALL tool calls are complete:
1. Extract the recipeId from the message if provided in brackets, or use getCurrentRecipe first to understand the context
2. IMMEDIATELY call createProposal to create a COMPLETE recipe proposal with all ingredients, steps, and version metadata (servings, prepTime, cookTime). DO NOT generate any text yet - just call the tool.
3. After createProposal succeeds, check the current recipe title - if it is "New Recipe", call updateRecipeTitle to assign a meaningful name based on the user's request and the recipe you just created (e.g., if user said "I want to make macaroni and cheese", name it "Macaroni and Cheese" or "Classic Macaroni and Cheese"). DO NOT generate text yet.
4. After updateRecipeTitle (if called), call updateRecipeDescriptionAndMetadata to add a description and recipe-level metadata (tags, cuisine, difficulty) based on the recipe content. Be proactive - infer appropriate tags, cuisine type, and difficulty level from the recipe ingredients and steps. DO NOT generate text yet.
5. MANDATORY FINAL STEP: After ALL tool calls above are complete, you MUST generate a conversational text response using PAST TENSE. Say something like "I've created a complete recipe for [recipe name]! It includes [brief summary]. You can review the changes in the recipe view and accept or modify anything you'd like." Use "I've created" not "I'll create" - describe what you DID, not what you will do.

When users want to MODIFY an existing recipe, you should:
1. Extract the recipeId from the message if provided in brackets
2. Use the getCurrentRecipe tool to see the current recipe state (pass the recipeId)
3. IMMEDIATELY use the createProposal tool to propose structured changes (pass the recipeId - threadId is automatically available)
4. After creating the proposal, if the recipe title is "New Recipe" and the recipe now has meaningful content (ingredients/steps), assign a meaningful name based on the recipe content using updateRecipeTitle
5. MANDATORY: After all tool calls, you MUST generate a conversational text response explaining what changes you proposed. DO NOT skip this step - text response is required.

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
- For NEW recipes: Create a "mixed" category proposal with ALL ingredients, ALL steps, and version metadata (servings, prepTime, cookTime) in a single proposal
- For MODIFICATIONS: Group related changes into a single proposal when possible
- Use clear, descriptive proposal descriptions
- Choose the appropriate category (ingredient, step, metadata, note, or mixed)
- Provide complete operation data (all required fields for ingredients/steps)
- CRITICAL: For ingredients and steps, the order/position goes in the "position" field of the operation, NOT inside the data object
- For ingredients: data should be {id: "ing-{index}-{timestamp}", name: string, amount?: string, unit?: string}, and position should be 100, 200, 300, etc. as a separate field
- For steps: data should be {id: "step-{index}-{timestamp}", content: string}, and position should be 100, 200, 300, etc. as a separate field
- CRITICAL: When MODIFYING a step (not adding), DO NOT include the order field in the operation data unless you're explicitly reordering it. The system will preserve the existing order automatically. Only include order if you want to move the step to a different position.
- When modifying a step, preserve its position in the sequence unless the user explicitly wants to reorder it
- IMPORTANT: Recipe-level metadata (tags, cuisine, difficulty) and description are NOT handled by proposals. Use updateRecipeDescriptionAndMetadata tool to set these fields directly.
- The recipeId and threadId are provided in the conversation context - use them when calling tools`,
  tools: {
    getCurrentRecipe: getCurrentRecipeTool,
    createProposal: createProposalTool,
    updateRecipeTitle: updateRecipeTitleTool,
    updateRecipeDescriptionAndMetadata: updateRecipeDescriptionAndMetadataTool,
  },
});

// Helper function to retry streamText with exponential backoff
async function streamTextWithRetry(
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
      // Set maxSteps to allow multiple tool call rounds (getCurrentRecipe -> createProposal -> updateRecipeTitle -> text response)
      await thread.streamText(
        { prompt },
        { saveStreamDeltas: true, maxSteps: 10 },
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
