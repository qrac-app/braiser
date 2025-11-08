import { z } from 'zod';

// Zod schemas for operation data - provides type safety for agent tool calls
export const IngredientDataSchema = z.object({
  id: z.string().describe('Unique identifier for the ingredient'),
  name: z.string().describe('Name of the ingredient'),
  amount: z
    .string()
    .optional()
    .describe('Amount of the ingredient (e.g., "2", "1/2")'),
  unit: z
    .string()
    .optional()
    .describe('Unit of measurement (e.g., "cups", "tablespoons", "oz")'),
});

export const StepDataSchema = z.object({
  id: z.string().describe('Unique identifier for the step'),
  content: z.string().describe('The step instruction text'),
});

// Version-level metadata: servings, prepTime, cookTime (stored on recipeVersions, versioned)
export const VersionMetadataDataSchema = z.object({
  servings: z
    .number()
    .optional()
    .describe('Number of servings (must be a number, not a string)'),
  prepTime: z
    .number()
    .optional()
    .describe(
      'Preparation time in minutes (must be a number, not a string like "10 minutes")',
    ),
  cookTime: z
    .number()
    .optional()
    .describe(
      'Cooking time in minutes (must be a number, not a string like "30 minutes")',
    ),
});

export const NoteDataSchema = z.object({
  id: z.string().describe('Unique identifier for the note'),
  content: z.string().describe('The note content text'),
});

// Discriminated union for operation data based on target type
export const OperationDataSchema = z.discriminatedUnion('target', [
  z.object({
    target: z.literal('ingredient'),
    data: IngredientDataSchema,
  }),
  z.object({
    target: z.literal('step'),
    data: StepDataSchema,
  }),
  z.object({
    target: z.literal('metadata'),
    data: VersionMetadataDataSchema,
  }),
  z.object({
    target: z.literal('note'),
    data: NoteDataSchema,
  }),
]);

// Schema for extracting recipes from scraped content using structured outputs
export const extractedRecipeSchema = z.object({
  title: z.string().describe('The recipe title'),
  description: z
    .string()
    .optional()
    .describe('A brief description of the recipe'),
  ingredients: z
    .array(
      z.object({
        name: z.string().describe('Name of the ingredient'),
        amount: z
          .string()
          .optional()
          .describe('Amount (e.g., "2", "1/2", "1 cup")'),
        unit: z
          .string()
          .optional()
          .describe('Unit of measurement (e.g., "cups", "tablespoons")'),
      }),
    )
    .describe('List of all ingredients with amounts and units'),
  steps: z
    .array(z.string())
    .describe('List of cooking instructions/steps in order'),
  versionMetadata: z
    .object({
      servings: z
        .number()
        .optional()
        .describe('Number of servings (must be a number)'),
      prepTime: z
        .number()
        .optional()
        .describe(
          'Preparation time in minutes (must be a number, not a string)',
        ),
      cookTime: z
        .number()
        .optional()
        .describe('Cooking time in minutes (must be a number, not a string)'),
    })
    .optional()
    .describe('Version-level metadata: servings, prep time, cook time'),
  recipeMetadata: z
    .object({
      tags: z
        .array(z.string())
        .optional()
        .describe('Tags for categorizing the recipe'),
      cuisine: z
        .string()
        .optional()
        .describe('Cuisine type (e.g., "Italian", "Mexican")'),
      difficulty: z
        .string()
        .optional()
        .describe('Difficulty level (e.g., "Easy", "Medium", "Hard")'),
    })
    .optional()
    .describe('Recipe-level metadata: tags, cuisine, difficulty'),
});

// Schema for planning complete recipe creation using structured output
// This ensures description is always created for new recipes
export const recipeCreationPlanSchema = z.object({
  title: z.string().describe('The recipe title'),
  description: z
    .string()
    .min(1)
    .describe(
      'A brief description of the recipe - REQUIRED, must not be empty',
    ),
  ingredients: z
    .array(
      z.object({
        name: z.string().describe('Name of the ingredient'),
        amount: z
          .string()
          .optional()
          .describe('Amount (e.g., "2", "1/2", "1 cup")'),
        unit: z
          .string()
          .optional()
          .describe('Unit of measurement (e.g., "cups", "tablespoons")'),
      }),
    )
    .describe('List of all ingredients'),
  steps: z
    .array(z.string())
    .describe('List of cooking instructions/steps in order'),
  versionMetadata: VersionMetadataDataSchema.optional(),
  recipeMetadata: z
    .object({
      tags: z
        .array(z.string())
        .optional()
        .describe('Tags for categorizing the recipe'),
      cuisine: z
        .string()
        .optional()
        .describe('Cuisine type (e.g., "Italian", "Mexican")'),
      difficulty: z
        .string()
        .optional()
        .describe('Difficulty level (e.g., "Easy", "Medium", "Hard")'),
    })
    .optional()
    .describe('Recipe-level metadata: tags, cuisine, difficulty'),
});
