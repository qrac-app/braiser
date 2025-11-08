import { createTool } from '@convex-dev/agent';
import { google } from '@ai-sdk/google';
import { generateObject } from 'ai';
import Firecrawl from '@mendable/firecrawl-js';
import { z } from 'zod';
import { api, internal } from '../_generated/api';
import {
  IngredientDataSchema,
  NoteDataSchema,
  StepDataSchema,
  VersionMetadataDataSchema,
  extractedRecipeSchema,
  recipeCreationPlanSchema,
} from './schemas';
import type { Id } from '../_generated/dataModel';

// Agent tool: Get current recipe state
export const getCurrentRecipeTool = createTool({
  description: `Get the current state of a recipe including ingredients, steps, notes, metadata, and the recipe title.

WHEN TO USE:
- ALWAYS call this tool FIRST when modifying an existing recipe to see the current state
- Use before creating proposals to understand what already exists
- The recipeId is provided in the conversation context (extract from "[Recipe ID: ...]" in messages)

RETURNS:
- Recipe title, description, and full current version with all ingredients, steps, notes, and metadata`,
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to retrieve (provided in conversation context)',
      ),
  }) as any,
  handler: async (ctx, args: { recipeId: string }): Promise<any> => {
    // Get both recipe metadata and current version
    const [recipe, version]: [any, any] = await Promise.all([
      // @ts-ignore - TypeScript limitation with deep Convex generic types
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
export const createProposalTool = createTool({
  description: `Create a proposal to modify a recipe (add/modify/delete ingredients, steps, notes, or metadata).

CRITICAL WORKFLOW:
- For NEW recipes: You MUST include ALL ingredients, ALL steps, and VERSION-LEVEL metadata in a single "mixed" category proposal
- The operations array MUST NOT be empty
- Always call this tool BEFORE generating text responses - use past tense in responses ("I've created..." not "I'll create...")

WHEN TO USE:
- Creating complete new recipes: Use category "mixed" with all ingredients, steps, and metadata
- Modifying existing recipes: Use specific category (ingredient, step, metadata, note) or "mixed" for multiple types
- Group related changes into a single proposal when possible

DATA FORMAT REQUIREMENTS:
- Version-level metadata (servings, prepTime, cookTime): MUST be NUMBERS, not strings
  ✓ Correct: {servings: 4, prepTime: 15, cookTime: 30}
  ✗ Wrong: {servings: "4", prepTime: "15 minutes", cookTime: "30 min"}
- For ingredients/steps/notes: position goes in the "position" field (100, 200, 300, etc.), NOT inside the data object
- For metadata: NO position field needed (metadata is not ordered)
- For ingredients: data = {id: "ing-{index}-{timestamp}", name: string (REQUIRED, non-empty), amount?: string, unit?: string}
  ✓ Correct: {id: "ing-0-123456", name: "Flour", amount: "2", unit: "cups"}
  ✗ Wrong: {id: "ing-0-123456", amount: "2", unit: "cups"} (missing name)
- For steps: data = {id: "step-{index}-{timestamp}", content: string (REQUIRED, non-empty)}
  ✓ Correct: {id: "step-0-123456", content: "Mix ingredients together"}
  ✗ Wrong: {id: "step-0-123456"} (missing content)
- For notes: data = {id: "note-{index}-{timestamp}", content: string (REQUIRED, non-empty)}
- For metadata: data = {servings?: number, prepTime?: number, cookTime?: number} (all numbers, not strings)
- When MODIFYING (not adding): DO NOT include position unless explicitly reordering

EXAMPLES:
- New recipe: category="mixed", operations=[...all ingredients..., ...all steps..., {type:"add", target:"metadata", data:{servings:4, prepTime:15, cookTime:30}}]
- Add ingredient: category="ingredient", operations=[{type:"add", target:"ingredient", position:200, data:{id:"ing-1", name:"Flour", amount:"1", unit:"cup"}}]
- Add metadata: category="metadata", operations=[{type:"add", target:"metadata", data:{servings:4, prepTime:15, cookTime:30}}]
- Modify step: category="step", operations=[{type:"modify", target:"step", targetId:"step-1", data:{id:"step-1", content:"Updated content"}}]
- Add note: category="note", operations=[{type:"add", target:"note", position:100, data:{id:"note-1", content:"..."}}]`,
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
            .union([
              IngredientDataSchema,
              StepDataSchema,
              VersionMetadataDataSchema,
              NoteDataSchema,
            ])
            .optional()
            .describe(
              'REQUIRED for add/modify operations, NOT needed for delete/reorder. Type must match target: ingredient -> IngredientData, step -> StepData, metadata -> VersionMetadataData (servings/prepTime/cookTime as numbers, not strings), note -> NoteData ({id: string, content: string}). NOTE: order/position goes in the position field, NOT in data.',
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
  ): Promise<any> => {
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

    // Validate operations based on their type
    for (const op of args.operations) {
      if (op.type === 'add') {
        if (!op.data) {
          throw new Error(
            `Add operation for ${op.target} must include data field with required properties`,
          );
        }
        if (op.target !== 'metadata' && !op.position) {
          throw new Error(
            `Add operation for ${op.target} must include position/order field`,
          );
        }
        // Validate required fields for each target type
        if (op.target === 'ingredient') {
          if (
            !op.data.name ||
            typeof op.data.name !== 'string' ||
            op.data.name.trim().length === 0
          ) {
            throw new Error(
              `Add ingredient operation must include a non-empty name field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
          if (!op.data.id || typeof op.data.id !== 'string') {
            throw new Error(
              `Add ingredient operation must include an id field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
        } else if (op.target === 'step') {
          if (
            !op.data.content ||
            typeof op.data.content !== 'string' ||
            op.data.content.trim().length === 0
          ) {
            throw new Error(
              `Add step operation must include a non-empty content field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
          if (!op.data.id || typeof op.data.id !== 'string') {
            throw new Error(
              `Add step operation must include an id field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
        } else if (op.target === 'note') {
          if (
            !op.data.content ||
            typeof op.data.content !== 'string' ||
            op.data.content.trim().length === 0
          ) {
            throw new Error(
              `Add note operation must include a non-empty content field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
          if (!op.data.id || typeof op.data.id !== 'string') {
            throw new Error(
              `Add note operation must include an id field in data. Got: ${JSON.stringify(op.data)}`,
            );
          }
        }
      } else if (op.type === 'modify') {
        if (!op.data) {
          throw new Error(
            `Modify operation for ${op.target} must include data field with the updated properties`,
          );
        }
        if (!op.targetId) {
          throw new Error(
            `Modify operation for ${op.target} must include a non-empty targetId field`,
          );
        }
      } else {
        // Delete and reorder operations don't need data, only targetId
        if (!op.targetId) {
          throw new Error(
            `${op.type} operation for ${op.target} must include a non-empty targetId field`,
          );
        }
      }
    }

    // Call the mutation to create the proposal
    const proposalId: any = await ctx.runMutation(
      // @ts-ignore - TypeScript limitation with deep Convex generic types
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

    // Return explicit success message so agent can verify the tool succeeded
    return {
      success: true,
      proposalId: proposalId,
      message: `Successfully created proposal with ${args.operations.length} operations`,
    };
  },
});

// Agent tool: Update recipe title
export const updateRecipeTitleTool = createTool({
  description: `Update the title/name of a recipe.

WHEN TO USE:
- When recipe has generic name like "New Recipe" or is empty/missing and you want to assign meaningful name based on content
- When user explicitly asks to rename the recipe
- AFTER creating recipe content (not before) - you need content to name it properly
- Base name on user's request for new recipes, or on recipe content for existing recipes

WHEN NOT TO USE:
- If recipe already has a meaningful, specific title (not generic like "New Recipe")
- Check the current recipe state first using getCurrentRecipe to see if title already exists

EXAMPLES:
- User says "I want to make macaroni and cheese" → name it "Macaroni and Cheese" or "Classic Macaroni and Cheese"
- Recipe with chocolate, flour, sugar → name it "Chocolate Chip Cookies" or "Classic Chocolate Chip Cookies"
- Generate clear, descriptive names (e.g., "Spaghetti Carbonara", "Taco Salad")`,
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
    await ctx.runMutation(
      // @ts-ignore - TypeScript limitation with deep Convex generic types
      api.recipes.updateRecipeMetadata,
      {
        recipeId: args.recipeId as Id<'recipes'>,
        title: args.title,
      },
    );

    return { success: true, newTitle: args.title };
  },
});

// Agent tool: Update recipe description and recipe-level metadata
export const updateRecipeDescriptionAndMetadataTool = createTool({
  description: `Update the recipe description and/or recipe-level metadata (tags, cuisine, difficulty).

CRITICAL DISTINCTION:
- This tool updates RECIPE-LEVEL metadata (non-versioned): tags, cuisine, difficulty
- These are stored on the recipe itself and do NOT change with versions
- These are STRINGS (e.g., tags: ["vegetarian"], cuisine: "Italian", difficulty: "Easy")
- This is DIFFERENT from version-level metadata (servings, prepTime, cookTime)
- Version-level metadata MUST be updated via createProposal with target='metadata' and must be NUMBERS

WHEN TO USE:
- When creating new recipes: Add description ONLY if it doesn't already exist (check with getCurrentRecipe first)
- When user explicitly asks to update description or metadata
- Be proactive: Infer appropriate tags, cuisine type, and difficulty from ingredients and steps
- Use after creating recipe content, not before

WHEN NOT TO USE:
- If recipe already has a description, do NOT overwrite it unless user explicitly asks
- Check the current recipe state first using getCurrentRecipe to see if description already exists

EXAMPLES:
- Recipe with pasta, tomatoes, basil → tags: ["Italian", "vegetarian"], cuisine: "Italian", difficulty: "Easy"
- Recipe with complex techniques → difficulty: "Hard"
- Description should be brief overview helping users understand what the recipe is about`,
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

// Agent tool: Create complete recipe with structured output
// This ensures description is always created for new recipes
export const createCompleteRecipeTool = createTool({
  description: `Create a complete new recipe with title, description (REQUIRED), ingredients, steps, and metadata all at once using structured output.
  
Use this for NEW/EMPTY recipes when getCurrentRecipe shows no ingredients or steps.
This tool uses structured output to ensure ALL fields including description are created together atomically.

WHEN TO USE:
- For completely new/empty recipes (check with getCurrentRecipe first)
- When user requests a new recipe (e.g., "Help me make pancakes")
- This tool handles everything: proposal creation, title update, description creation, and metadata

WHEN NOT TO USE:
- For modifying existing recipes (use createProposal instead)
- If recipe already has ingredients or steps`,
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to create (provided in conversation context)',
      ),
    userRequest: z
      .string()
      .describe(
        'The user\'s request for the recipe (e.g., "Help me make pancakes" or "Create a chocolate cake recipe")',
      ),
  }) as any,
  handler: async (
    ctx,
    args: { recipeId: string; userRequest: string },
  ): Promise<any> => {
    // Get threadId from context (provided automatically by Convex Agent)
    if (!ctx.threadId) {
      throw new Error('threadId is required but not available in context');
    }

    // Use structured output to generate complete recipe plan
    const model = google('gemini-2.0-flash-lite');
    const planResult = await generateObject({
      model,
      schema: recipeCreationPlanSchema,
      prompt: `Based on this user request, create a complete recipe plan with title, description (REQUIRED - must be informative and helpful, at least 1 sentence), ingredients, steps, and metadata.

User request: ${args.userRequest}

Generate a complete, standard recipe for this dish. The description is REQUIRED and must be a brief, informative overview that helps users understand what the recipe is about.`,
    });

    const plan = planResult.object;

    // Convert to proposal operations
    const operations: Array<{
      type: 'add';
      target: 'ingredient' | 'step' | 'metadata';
      position?: number;
      data: any;
    }> = [];

    // Add ingredients
    plan.ingredients.forEach((ing, index) => {
      operations.push({
        type: 'add',
        target: 'ingredient',
        position: (index + 1) * 100,
        data: {
          id: `ing-${index}-${Date.now()}`,
          name: ing.name,
          amount: ing.amount,
          unit: ing.unit,
        },
      });
    });

    // Add steps
    plan.steps.forEach((step, index) => {
      operations.push({
        type: 'add',
        target: 'step',
        position: (index + 1) * 100,
        data: {
          id: `step-${index}-${Date.now()}`,
          content: step,
        },
      });
    });

    // Add version metadata
    if (plan.versionMetadata) {
      operations.push({
        type: 'add',
        target: 'metadata',
        data: plan.versionMetadata,
      });
    }

    // Create proposal
    const proposalId: any = await ctx.runMutation(
      // @ts-ignore - TypeScript limitation with deep Convex generic types
      internal.proposals.createProposalForAgent,
      {
        recipeId: args.recipeId as Id<'recipes'>,
        threadId: ctx.threadId,
        agentMessageId: ctx.messageId,
        category: 'mixed',
        operations,
        description: `Created complete recipe: ${plan.title}`,
      },
    );

    // Update title, description, and recipe-level metadata atomically
    await ctx.runMutation(
      // @ts-ignore - TypeScript limitation with deep Convex generic types
      api.recipes.updateRecipeMetadata,
      {
        recipeId: args.recipeId as Id<'recipes'>,
        title: plan.title,
        description: plan.description, // Guaranteed to exist and be non-empty
        metadata: plan.recipeMetadata,
      },
    );

    return {
      success: true,
      proposalId,
      title: plan.title,
      description: plan.description,
      ingredientsCount: plan.ingredients.length,
      stepsCount: plan.steps.length,
    };
  },
});

// Agent tool: Create recipe from URL
export const createRecipeFromUrlTool = createTool({
  description: `Create a recipe from a URL by scraping the page, extracting recipe data, and creating proposals automatically.

WHEN TO USE:
- When users provide URLs in their messages (e.g., "Make a recipe from https://example.com/recipe" or just pastes a URL)
- This tool handles the entire workflow: scraping, parsing, and creating proposals
- Works for any recipe website - the tool automatically extracts ingredients, steps, metadata, title, and description

RETURNS:
- Success status with details about what was created (proposalId, title, ingredients count, steps count)
- Error message if scraping or extraction fails

This tool automatically:
1. Scrapes the URL content
2. Extracts recipe data using structured parsing
3. Checks if recipe is empty or has existing content
4. Creates proposals with all extracted data
5. Updates recipe title and description

You do not need to call scrapeUrl, getCurrentRecipe, createProposal, updateRecipeTitle, or updateRecipeDescriptionAndMetadata separately - this tool handles everything.`,
  args: z.object({
    recipeId: z
      .string()
      .describe(
        'The ID of the recipe to create/update (provided in conversation context)',
      ),
    url: z
      .string()
      .describe('The URL to scrape. Must be a valid HTTP/HTTPS URL.'),
  }) as any,
  handler: async (
    ctx,
    args: { recipeId: string; url: string },
  ): Promise<any> => {
    // Get threadId from context (provided automatically by Convex Agent)
    if (!ctx.threadId) {
      throw new Error('threadId is required but not available in context');
    }

    try {
      // Step 1: Validate URL format
      try {
        new URL(args.url);
      } catch {
        return {
          success: false,
          error:
            'Invalid URL format. Please provide a valid HTTP or HTTPS URL.',
        };
      }

      // Step 2: Scrape the URL (reuse logic from scrapeUrlTool)
      const apiKey = process.env.FIRECRAWL_API_KEY;
      if (!apiKey) {
        return {
          success: false,
          error: 'URL scraping is not configured. Please contact support.',
        };
      }

      const firecrawl = new Firecrawl({ apiKey });

      let scrapeResult;
      try {
        scrapeResult = await firecrawl.scrapeUrl(args.url, {
          formats: ['markdown'],
        });
      } catch (error) {
        console.error('Error scraping URL:', error);
        return {
          success: false,
          error:
            'Failed to scrape content from URL. The page may be inaccessible or the URL may be invalid.',
        };
      }

      // Check if the response has markdown content
      if (!('markdown' in scrapeResult)) {
        return {
          success: false,
          error:
            'No content found at this URL. The page may be empty or inaccessible.',
        };
      }

      const markdownContent = scrapeResult.markdown;
      if (!markdownContent || markdownContent.trim().length === 0) {
        return {
          success: false,
          error:
            'The scraped content is empty. The page may not have readable content.',
        };
      }

      // Truncate content to avoid token limits
      const maxContentLength = 15000;
      const truncatedContent =
        markdownContent.length > maxContentLength
          ? markdownContent.substring(0, maxContentLength) +
            '\n\n[... content truncated ...]'
          : markdownContent;

      // Step 3: Use structured output to extract recipe data
      const model = google('gemini-2.0-flash-lite');
      let extractedRecipe;
      try {
        const extractionResult = await generateObject({
          model,
          schema: extractedRecipeSchema,
          prompt: `Extract recipe information from this scraped web page content. Parse the markdown and identify:
- Recipe title (look for headings, title tags, or infer from content)
- Recipe description (look for description, summary, or first paragraph)
- ALL ingredients with names, amounts, and units
- ALL step-by-step cooking instructions
- Metadata: servings, prep time, cook time (as numbers, not strings)
- Recipe-level metadata: tags, cuisine, difficulty (as strings)

Scraped content:
${truncatedContent}

Extract all recipe information and structure it according to the schema.`,
        });
        extractedRecipe = extractionResult.object;
      } catch (error) {
        console.error('Error extracting recipe from content:', error);
        return {
          success: false,
          error:
            'Failed to extract recipe information from the scraped content. The page may not contain a recipe.',
        };
      }

      // Validate that we have essential recipe data
      if (extractedRecipe.ingredients.length === 0) {
        return {
          success: false,
          error:
            'No ingredients found in the scraped content. This may not be a recipe page.',
        };
      }

      if (extractedRecipe.steps.length === 0) {
        return {
          success: false,
          error:
            'No cooking steps found in the scraped content. This may not be a recipe page.',
        };
      }

      // Step 4: Check current recipe state (we always create proposals, regardless of whether recipe is empty)
      await Promise.all([
        // @ts-ignore - TypeScript limitation with deep Convex generic types
        ctx.runQuery(api.recipes.getRecipe, {
          recipeId: args.recipeId as Id<'recipes'>,
        }),
        // @ts-ignore - TypeScript limitation with deep Convex generic types
        ctx.runQuery(api.recipes.getCurrentVersion, {
          recipeId: args.recipeId as Id<'recipes'>,
        }),
      ]);

      // Step 5: Convert extracted data to proposal operations
      const timestamp = Date.now();
      const operations: Array<{
        type: 'add';
        target: 'ingredient' | 'step' | 'metadata';
        position?: number;
        data: any;
      }> = [];

      // Add ingredients
      extractedRecipe.ingredients.forEach((ing, index) => {
        operations.push({
          type: 'add',
          target: 'ingredient',
          position: (index + 1) * 100,
          data: {
            id: `ing-${index}-${timestamp}`,
            name: ing.name,
            amount: ing.amount,
            unit: ing.unit,
          },
        });
      });

      // Add steps
      extractedRecipe.steps.forEach((step, index) => {
        operations.push({
          type: 'add',
          target: 'step',
          position: (index + 1) * 100,
          data: {
            id: `step-${index}-${timestamp}`,
            content: step,
          },
        });
      });

      // Add version metadata if available
      if (extractedRecipe.versionMetadata) {
        operations.push({
          type: 'add',
          target: 'metadata',
          data: extractedRecipe.versionMetadata,
        });
      }

      // Step 6: Create proposal
      const proposalId: any = await ctx.runMutation(
        // @ts-ignore - TypeScript limitation with deep Convex generic types
        internal.proposals.createProposalForAgent,
        {
          recipeId: args.recipeId as Id<'recipes'>,
          threadId: ctx.threadId,
          agentMessageId: ctx.messageId,
          category: 'mixed',
          operations,
          description: `Extracted recipe from URL: ${args.url}`,
        },
      );

      // Step 7: Update title, description, and recipe-level metadata atomically
      await ctx.runMutation(
        // @ts-ignore - TypeScript limitation with deep Convex generic types
        api.recipes.updateRecipeMetadata,
        {
          recipeId: args.recipeId as Id<'recipes'>,
          title: extractedRecipe.title,
          description: extractedRecipe.description,
          metadata: extractedRecipe.recipeMetadata,
        },
      );

      return {
        success: true,
        proposalId,
        title: extractedRecipe.title,
        description: extractedRecipe.description,
        ingredientsCount: extractedRecipe.ingredients.length,
        stepsCount: extractedRecipe.steps.length,
        message: `Successfully created recipe from URL with ${extractedRecipe.ingredients.length} ingredients and ${extractedRecipe.steps.length} steps`,
      };
    } catch (error) {
      console.error('Unexpected error in createRecipeFromUrlTool:', error);
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred while creating recipe from URL.',
      };
    }
  },
});

// Agent tool: Scrape URL content
export const scrapeUrlTool = createTool({
  description: `Scrape content from a web URL and return it as markdown. This tool can scrape any type of web page content including recipes, cooking techniques, blog posts, articles, etc.

WHEN TO USE:
- When the user provides a URL in their message (e.g., "Make a recipe from https://example.com/recipe" or just pastes a URL)
- When you need to read content from a web page to help with recipe creation or modification
- Works for any type of content - recipes, cooking techniques, ingredient information, etc.

CRITICAL: If the scraped content contains a complete recipe (ingredients and cooking steps):
- You MUST extract all ingredients, steps, metadata, title, and description from the content
- You MUST use createProposal (or createCompleteRecipe for empty recipes) to create proposals
- You MUST use updateRecipeTitle to set the recipe title (extract from content or infer from recipe name)
- You MUST use updateRecipeDescriptionAndMetadata to set the description (extract from content or create a brief description)
- DO NOT just describe the recipe in your response - the user expects to see proposals they can accept
- Parse the markdown content carefully to extract: recipe title, description, ingredient names, amounts, units, step-by-step instructions, servings, prep time, cook time, etc.

RETURNS:
- Markdown content from the scraped page (truncated to ~15000 characters if longer)
- Error message if scraping fails (e.g., invalid URL, page not accessible, etc.)

After scraping, examine the content and create proposals if it's a recipe.`,
  args: z.object({
    url: z
      .string()
      .describe('The URL to scrape. Must be a valid HTTP/HTTPS URL.'),
  }) as any,
  handler: async (_ctx, args: { url: string }): Promise<any> => {
    try {
      // Validate URL format
      try {
        new URL(args.url);
      } catch {
        return {
          success: false,
          error:
            'Invalid URL format. Please provide a valid HTTP or HTTPS URL.',
        };
      }

      // Get Firecrawl API key from environment
      const apiKey = process.env.FIRECRAWL_API_KEY;
      if (!apiKey) {
        return {
          success: false,
          error: 'URL scraping is not configured. Please contact support.',
        };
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
        return {
          success: false,
          error:
            'Failed to scrape content from URL. The page may be inaccessible or the URL may be invalid.',
        };
      }

      // Check if the response has markdown content
      if (!('markdown' in scrapeResult)) {
        return {
          success: false,
          error:
            'No content found at this URL. The page may be empty or inaccessible.',
        };
      }

      const markdownContent = scrapeResult.markdown;
      if (!markdownContent || markdownContent.trim().length === 0) {
        return {
          success: false,
          error:
            'The scraped content is empty. The page may not have readable content.',
        };
      }

      // Truncate content to avoid token limits
      // Most recipes are well under 15000 characters, but web pages can have lots of extra content
      const maxContentLength = 15000;
      const truncatedContent =
        markdownContent.length > maxContentLength
          ? markdownContent.substring(0, maxContentLength) +
            '\n\n[... content truncated ...]'
          : markdownContent;

      return {
        success: true,
        content: truncatedContent,
        originalLength: markdownContent.length,
        truncated: markdownContent.length > maxContentLength,
      };
    } catch (error) {
      console.error('Unexpected error in scrapeUrlTool:', error);
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : 'An unexpected error occurred while scraping the URL.',
      };
    }
  },
});
