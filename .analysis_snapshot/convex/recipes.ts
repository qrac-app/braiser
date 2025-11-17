import { v } from 'convex/values';
import { action, mutation, query } from './_generated/server';
import { autumn } from './autumn';
import { api, internal } from './_generated/api';
import { getAuthenticatedUserId, isAuthError } from './authUtils';
import { normalizeAutumnAccess } from './autumnFeatures';
import type { Doc, Id } from './_generated/dataModel';

/**
 * Check if user has permission to edit a recipe
 */
async function checkEditPermission(
  ctx: any,
  recipeId: Id<'recipes'>,
  userId: Id<'users'>,
): Promise<void> {
  const recipe = await ctx.db.get(recipeId);
  if (!recipe) {
    throw new Error('Recipe not found');
  }

  // Owner always has permission
  if (recipe.createdBy === userId) {
    return;
  }

  // Check collaborators array
  if (recipe.collaborators.includes(userId)) {
    return;
  }

  // Check recipeCollaborators table for more granular permissions
  const collaborator = await ctx.db
    .query('recipeCollaborators')
    .withIndex('by_recipe_user', (q: any) =>
      q.eq('recipeId', recipeId).eq('userId', userId),
    )
    .unique();

  if (
    collaborator &&
    (collaborator.role === 'owner' || collaborator.role === 'editor')
  ) {
    return;
  }

  throw new Error('You do not have permission to edit this recipe');
}

/**
 * Check if user has permission to view a recipe
 */
async function checkViewPermission(
  ctx: any,
  recipeId: Id<'recipes'>,
  userId: Id<'users'>,
): Promise<void> {
  const recipe = await ctx.db.get(recipeId);
  if (!recipe) {
    throw new Error('Recipe not found');
  }

  // Public recipes are viewable by anyone
  if (recipe.visibility === 'public') {
    return;
  }

  // Creator always has permission
  if (recipe.createdBy === userId) {
    return;
  }

  // Check collaborators
  if (recipe.collaborators.includes(userId)) {
    return;
  }

  // Check recipeCollaborators table
  const collaborator = await ctx.db
    .query('recipeCollaborators')
    .withIndex('by_recipe_user', (q: any) =>
      q.eq('recipeId', recipeId).eq('userId', userId),
    )
    .unique();

  if (collaborator) {
    return;
  }

  // Shared recipes: check if user is in collaborators array
  if (recipe.visibility === 'shared') {
    throw new Error('You do not have permission to view this recipe');
  }

  // Private recipes: only creator and explicit collaborators
  throw new Error('You do not have permission to view this recipe');
}

/**
 * Internal mutation to create a recipe (without limit check)
 * This is called by the createRecipe action after limit verification
 */
export const createRecipeInternal = mutation({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    visibility: v.optional(
      v.union(v.literal('private'), v.literal('shared'), v.literal('public')),
    ),
    ingredients: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        amount: v.optional(v.string()),
        unit: v.optional(v.string()),
        order: v.number(),
      }),
    ),
    steps: v.array(
      v.object({
        id: v.string(),
        content: v.string(),
        order: v.number(),
      }),
    ),
    notes: v.optional(
      v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
    ),
    metadata: v.optional(
      v.object({
        servings: v.optional(v.number()),
        prepTime: v.optional(v.number()),
        cookTime: v.optional(v.number()),
        tags: v.optional(v.array(v.string())),
        cuisine: v.optional(v.string()),
        difficulty: v.optional(v.string()),
      }),
    ),
  },
  returns: v.object({
    recipeId: v.id('recipes'),
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const now = Date.now();

    // Split metadata into recipe-level and version-level metadata
    // Recipe-level metadata (non-versioned): tags, cuisine, difficulty - stored on recipes table
    // Version-level metadata (versioned): servings, prepTime, cookTime - stored on recipeVersions table
    const recipeMetadata = args.metadata
      ? {
          tags: args.metadata.tags,
          cuisine: args.metadata.cuisine,
          difficulty: args.metadata.difficulty,
        }
      : undefined;

    const versionMetadata = args.metadata
      ? {
          servings: args.metadata.servings,
          prepTime: args.metadata.prepTime,
          cookTime: args.metadata.cookTime,
        }
      : undefined;

    // Create recipe
    const recipeId = await ctx.db.insert('recipes', {
      title: args.title,
      description: args.description,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
      visibility: args.visibility || 'private',
      collaborators: [],
      metadata: recipeMetadata,
    });

    // Create initial version
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId,
      versionNumber: 1,
      createdBy: userId,
      createdAt: now,
      changeType: 'initial',
      changeDescription: 'Initial recipe version',
      ingredients: args.ingredients,
      steps: args.steps,
      notes: args.notes,
      metadata: versionMetadata,
    });

    // Update recipe with current version
    await ctx.db.patch(recipeId, {
      currentVersionId: versionId,
    });

    return { recipeId, versionId };
  },
});

/**
 * Create a new recipe with initial version (with limit check)
 * This is the public API that should be called from the frontend
 */
export const createRecipe = action({
  args: {
    title: v.string(),
    description: v.optional(v.string()),
    visibility: v.optional(
      v.union(v.literal('private'), v.literal('shared'), v.literal('public')),
    ),
    ingredients: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        amount: v.optional(v.string()),
        unit: v.optional(v.string()),
        order: v.number(),
      }),
    ),
    steps: v.array(
      v.object({
        id: v.string(),
        content: v.string(),
        order: v.number(),
      }),
    ),
    notes: v.optional(
      v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
    ),
    metadata: v.optional(
      v.object({
        servings: v.optional(v.number()),
        prepTime: v.optional(v.number()),
        cookTime: v.optional(v.number()),
        tags: v.optional(v.array(v.string())),
        cuisine: v.optional(v.string()),
        difficulty: v.optional(v.string()),
      }),
    ),
  },
  returns: v.object({
    recipeId: v.id('recipes'),
    versionId: v.id('recipeVersions'),
  }),
  handler: async (
    ctx,
    args,
  ): Promise<{
    recipeId: Id<'recipes'>;
    versionId: Id<'recipeVersions'>;
  }> => {
    // Check recipe limit before creating
    const { data: access, error: accessError } = await autumn.check(ctx, {
      featureId: 'recipe_limit',
    });

    if (accessError || !access) {
      throw new Error(
        `Unable to verify recipe limit: ${accessError?.message || 'Unknown error'}`,
      );
    }

    // Normalize access to handle unlimited features
    const normalized = normalizeAutumnAccess(access);
    if (!normalized.allowed) {
      throw new Error(
        "Recipe limit reached. You've reached your limit of 5 recipes. Upgrade to Pro for more recipes.",
      );
    }

    // Call the internal mutation to create the recipe
    const result: { recipeId: Id<'recipes'>; versionId: Id<'recipeVersions'> } =
      await ctx.runMutation(api.recipes.createRecipeInternal, args);

    // Track recipe creation usage (must be in action, not mutation, since it uses fetch)
    await autumn.track(ctx, {
      featureId: 'recipe_limit',
      value: 1,
    });

    return result;
  },
});

/**
 * Get a recipe by ID
 */
export const getRecipe = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.union(
    v.object({
      _id: v.id('recipes'),
      _creationTime: v.number(),
      title: v.string(),
      description: v.optional(v.string()),
      createdBy: v.id('users'),
      createdAt: v.number(),
      updatedAt: v.number(),
      currentVersionId: v.optional(v.id('recipeVersions')),
      visibility: v.union(
        v.literal('private'),
        v.literal('shared'),
        v.literal('public'),
      ),
      collaborators: v.array(v.id('users')),
      metadata: v.optional(
        v.object({
          tags: v.optional(v.array(v.string())),
          cuisine: v.optional(v.string()),
          difficulty: v.optional(v.string()),
        }),
      ),
      sourceUrl: v.optional(v.string()),
      images: v.optional(v.array(v.id('recipeImages'))),
      primaryImageId: v.optional(v.id('recipeImages')),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    try {
      const userId = await getAuthenticatedUserId(ctx);
      await checkViewPermission(ctx, args.recipeId, userId);
      return await ctx.db.get(args.recipeId);
    } catch (error) {
      // Handle unauthenticated state gracefully (e.g., during sign-out)
      // Return null instead of throwing to prevent errors during auth transitions
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (isAuthError(errorMessage)) {
        return null;
      }
      // Also handle "Recipe not found" gracefully (e.g., after deletion)
      if (errorMessage === 'Recipe not found') {
        return null;
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get current version of a recipe
 */
export const getCurrentVersion = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.union(
    v.object({
      _id: v.id('recipeVersions'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      versionNumber: v.number(),
      createdBy: v.id('users'),
      createdAt: v.number(),
      parentVersionId: v.optional(v.id('recipeVersions')),
      changeType: v.union(
        v.literal('initial'),
        v.literal('edit'),
        v.literal('merge'),
        v.literal('rollback'),
      ),
      changeDescription: v.optional(v.string()),
      proposalId: v.optional(v.id('proposals')),
      ingredients: v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          amount: v.optional(v.string()),
          unit: v.optional(v.string()),
          order: v.number(),
        }),
      ),
      steps: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      notes: v.optional(
        v.array(
          v.object({
            id: v.string(),
            content: v.string(),
            order: v.number(),
          }),
        ),
      ),
      metadata: v.optional(
        v.object({
          servings: v.optional(v.number()),
          prepTime: v.optional(v.number()),
          cookTime: v.optional(v.number()),
        }),
      ),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    try {
      const userId = await getAuthenticatedUserId(ctx);
      await checkViewPermission(ctx, args.recipeId, userId);

      const recipe = await ctx.db.get(args.recipeId);
      if (!recipe) {
        return null;
      }

      if (!recipe.currentVersionId) {
        return null;
      }

      const result: Doc<'recipeVersions'> | null = await ctx.db.get(
        recipe.currentVersionId,
      );
      return result;
    } catch (error) {
      // Handle unauthenticated state gracefully (e.g., during sign-out)
      // Return null instead of throwing to prevent errors during auth transitions
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (isAuthError(errorMessage)) {
        return null;
      }
      // Also handle "Recipe not found" gracefully (e.g., after deletion)
      if (errorMessage === 'Recipe not found') {
        return null;
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get version history for a recipe
 */
export const getVersionHistory = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.array(
    v.object({
      _id: v.id('recipeVersions'),
      _creationTime: v.number(),
      versionNumber: v.number(),
      createdAt: v.number(),
      changeType: v.union(
        v.literal('initial'),
        v.literal('edit'),
        v.literal('merge'),
        v.literal('rollback'),
      ),
      changeDescription: v.optional(v.string()),
      createdBy: v.id('users'),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkViewPermission(ctx, args.recipeId, userId);

    const versions = await ctx.db
      .query('recipeVersions')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .order('desc')
      .collect();

    return versions.map((version) => ({
      _id: version._id,
      _creationTime: version._creationTime,
      versionNumber: version.versionNumber,
      createdAt: version.createdAt,
      changeType: version.changeType,
      changeDescription: version.changeDescription,
      createdBy: version.createdBy,
    }));
  },
});

/**
 * Get a specific version by ID
 */
export const getVersion = query({
  args: {
    versionId: v.id('recipeVersions'),
  },
  returns: v.union(
    v.object({
      _id: v.id('recipeVersions'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      versionNumber: v.number(),
      createdBy: v.id('users'),
      createdAt: v.number(),
      parentVersionId: v.optional(v.id('recipeVersions')),
      changeType: v.union(
        v.literal('initial'),
        v.literal('edit'),
        v.literal('merge'),
        v.literal('rollback'),
      ),
      changeDescription: v.optional(v.string()),
      proposalId: v.optional(v.id('proposals')),
      ingredients: v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          amount: v.optional(v.string()),
          unit: v.optional(v.string()),
          order: v.number(),
        }),
      ),
      steps: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      notes: v.optional(
        v.array(
          v.object({
            id: v.string(),
            content: v.string(),
            order: v.number(),
          }),
        ),
      ),
      metadata: v.optional(
        v.object({
          servings: v.optional(v.number()),
          prepTime: v.optional(v.number()),
          cookTime: v.optional(v.number()),
        }),
      ),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const version = await ctx.db.get(args.versionId);
    if (!version) {
      return null;
    }

    await checkViewPermission(ctx, version.recipeId, userId);
    return version;
  },
});

/**
 * Batch fetch recipes by IDs and format them consistently
 * Handles missing IDs gracefully by filtering them out
 */
async function fetchRecipesByIds(
  ctx: any,
  recipeIds: Array<Id<'recipes'>>,
): Promise<
  Array<{
    _id: Id<'recipes'>;
    _creationTime: number;
    title: string;
    description?: string;
    createdAt: number;
    updatedAt: number;
    visibility: 'private' | 'shared' | 'public';
    primaryImageId?: Id<'recipeImages'>;
  }>
> {
  if (recipeIds.length === 0) {
    return [];
  }

  // Batch fetch all recipes by ID
  const recipes = await Promise.all(recipeIds.map((id) => ctx.db.get(id)));

  // Filter out nulls (missing recipes) and format
  return recipes
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .map((r) => ({
      _id: r._id,
      _creationTime: r._creationTime,
      title: r.title,
      description: r.description,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      visibility: r.visibility,
      primaryImageId: r.primaryImageId,
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Get all recipes accessible to a user (created, collaborated, or public)
 * Returns recipes sorted by updatedAt (newest first)
 */
async function getUserAccessibleRecipes(
  ctx: any,
  userId: Id<'users'>,
): Promise<
  Array<{
    _id: Id<'recipes'>;
    _creationTime: number;
    title: string;
    description?: string;
    createdAt: number;
    updatedAt: number;
    visibility: 'private' | 'shared' | 'public';
    primaryImageId?: Id<'recipeImages'>;
  }>
> {
  // Get recipe IDs created by user (indexed query)
  const created = await ctx.db
    .query('recipes')
    .withIndex('by_creator', (q: any) => q.eq('createdBy', userId))
    .collect();
  const createdRecipeIds = created.map((r: Doc<'recipes'>) => r._id);

  // Get recipe IDs from recipeCollaborators table (indexed query)
  const collaboratorRecords = await ctx.db
    .query('recipeCollaborators')
    .withIndex('by_user', (q: any) => q.eq('userId', userId))
    .collect();
  const collaboratorRecipeIds = collaboratorRecords.map(
    (r: Doc<'recipeCollaborators'>) => r.recipeId,
  );

  // Get public recipe IDs (indexed query)
  const publicRecipes = await ctx.db
    .query('recipes')
    .withIndex('by_visibility', (q: any) => q.eq('visibility', 'public'))
    .collect();
  const publicRecipeIds = publicRecipes.map((r: Doc<'recipes'>) => r._id);

  // Combine and deduplicate recipe IDs
  const allRecipeIds = new Set<Id<'recipes'>>();
  createdRecipeIds.forEach((id: Id<'recipes'>) => {
    allRecipeIds.add(id);
  });
  collaboratorRecipeIds.forEach((id: Id<'recipes'>) => {
    allRecipeIds.add(id);
  });
  publicRecipeIds.forEach((id: Id<'recipes'>) => {
    allRecipeIds.add(id);
  });

  // Batch fetch all recipes using the helper
  return await fetchRecipesByIds(ctx, Array.from(allRecipeIds));
}

/**
 * List recipes for the authenticated user
 */
export const listRecipes = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id('recipes'),
      _creationTime: v.number(),
      title: v.string(),
      description: v.optional(v.string()),
      createdAt: v.number(),
      updatedAt: v.number(),
      visibility: v.union(
        v.literal('private'),
        v.literal('shared'),
        v.literal('public'),
      ),
      primaryImageId: v.optional(v.id('recipeImages')),
    }),
  ),
  handler: async (ctx) => {
    try {
      const userId = await getAuthenticatedUserId(ctx);
      return await getUserAccessibleRecipes(ctx, userId);
    } catch (error) {
      // Handle unauthenticated state gracefully (e.g., during sign-out)
      // Return empty array instead of throwing to prevent errors during auth transitions
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (isAuthError(errorMessage)) {
        return [];
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Search recipes for the authenticated user
 */
export const searchRecipes = query({
  args: {
    searchQuery: v.string(),
  },
  returns: v.array(
    v.object({
      _id: v.id('recipes'),
      _creationTime: v.number(),
      title: v.string(),
      description: v.optional(v.string()),
      createdAt: v.number(),
      updatedAt: v.number(),
      visibility: v.union(
        v.literal('private'),
        v.literal('shared'),
        v.literal('public'),
      ),
      primaryImageId: v.optional(v.id('recipeImages')),
    }),
  ),
  handler: async (ctx, args) => {
    try {
      const userId = await getAuthenticatedUserId(ctx);
      const queryLower = args.searchQuery.toLowerCase().trim();

      // Return empty array if search query is empty
      if (queryLower.length === 0) {
        return [];
      }

      // Get all accessible recipes
      const recipes = await getUserAccessibleRecipes(ctx, userId);

      // Filter recipes by search query (title or description)
      return recipes
        .filter((r) => {
          const titleMatch = r.title.toLowerCase().includes(queryLower);
          const descriptionMatch = r.description
            ? r.description.toLowerCase().includes(queryLower)
            : false;
          return titleMatch || descriptionMatch;
        })
        .slice(0, 10); // Limit to top 10 matches
    } catch (error) {
      // Handle unauthenticated state gracefully (e.g., during sign-out)
      // Return empty array instead of throwing to prevent errors during auth transitions
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (isAuthError(errorMessage)) {
        return [];
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get the next version number for a recipe
 */
async function getNextVersionNumber(
  ctx: any,
  recipeId: Id<'recipes'>,
): Promise<number> {
  const latestVersion = await ctx.db
    .query('recipeVersions')
    .withIndex('by_recipe', (q: any) => q.eq('recipeId', recipeId))
    .order('desc')
    .first();

  return latestVersion ? latestVersion.versionNumber + 1 : 1;
}

/**
 * Update recipe version directly (bypassing proposals)
 *
 * This mutation allows manual editing of recipe content by creating a new version
 * with the updated ingredients, steps, notes, and version metadata.
 */
export const updateRecipeVersion = mutation({
  args: {
    recipeId: v.id('recipes'),
    ingredients: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        amount: v.optional(v.string()),
        unit: v.optional(v.string()),
        order: v.number(),
      }),
    ),
    steps: v.array(
      v.object({
        id: v.string(),
        content: v.string(),
        order: v.number(),
      }),
    ),
    notes: v.optional(
      v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
    ),
    metadata: v.optional(
      v.object({
        servings: v.optional(v.number()),
        prepTime: v.optional(v.number()),
        cookTime: v.optional(v.number()),
      }),
    ),
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (!recipe.currentVersionId) {
      throw new Error('Recipe has no current version');
    }

    const now = Date.now();
    const nextVersionNumber = await getNextVersionNumber(ctx, args.recipeId);

    // Create new version
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId: args.recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: recipe.currentVersionId,
      changeType: 'edit',
      changeDescription: 'Manual edit',
      ingredients: args.ingredients,
      steps: args.steps,
      notes: args.notes,
      metadata: args.metadata,
    });

    // Update recipe with new current version
    await ctx.db.patch(args.recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    return { versionId };
  },
});

/**
 * Update version-level metadata only (servings, prepTime, cookTime)
 *
 * This mutation updates only the version-level metadata fields without touching
 * ingredients, steps, or notes. It reads the current version at mutation time
 * to avoid overwriting concurrent updates to those fields.
 */
export const updateRecipeVersionMetadata = mutation({
  args: {
    recipeId: v.id('recipes'),
    metadata: v.optional(
      v.object({
        servings: v.optional(v.number()),
        prepTime: v.optional(v.number()),
        cookTime: v.optional(v.number()),
      }),
    ),
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (!recipe.currentVersionId) {
      throw new Error('Recipe has no current version');
    }

    // Get the current version to preserve ingredients/steps/notes
    const currentVersion = await ctx.db.get(recipe.currentVersionId);
    if (!currentVersion) {
      throw new Error('Current version not found');
    }

    const now = Date.now();
    const nextVersionNumber = await getNextVersionNumber(ctx, args.recipeId);

    // Create new version with updated metadata but same ingredients/steps/notes
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId: args.recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: recipe.currentVersionId,
      changeType: 'edit',
      changeDescription: 'Metadata update',
      ingredients: currentVersion.ingredients,
      steps: currentVersion.steps,
      notes: currentVersion.notes,
      metadata: args.metadata,
    });

    // Update recipe with new current version
    await ctx.db.patch(args.recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    return { versionId };
  },
});

/**
 * Update recipe-level metadata (non-versioned fields)
 *
 * This mutation updates recipe-level metadata: tags, cuisine, difficulty.
 * These fields are stored on the recipes table and do not change with versions.
 *
 * For version-level metadata (servings, prepTime, cookTime), use proposals instead.
 */
export const updateRecipeMetadata = mutation({
  args: {
    recipeId: v.id('recipes'),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    visibility: v.optional(
      v.union(v.literal('private'), v.literal('shared'), v.literal('public')),
    ),
    metadata: v.optional(
      v.object({
        tags: v.optional(v.array(v.string())),
        cuisine: v.optional(v.string()),
        difficulty: v.optional(v.string()),
      }),
    ),
    sourceUrl: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    const updates: any = {
      updatedAt: Date.now(),
    };

    if (args.title !== undefined) {
      updates.title = args.title;
    }
    if (args.description !== undefined) {
      updates.description = args.description;
    }
    if (args.visibility !== undefined) {
      updates.visibility = args.visibility;
    }
    if (args.metadata !== undefined) {
      updates.metadata = args.metadata;
    }
    if (args.sourceUrl !== undefined) {
      updates.sourceUrl = args.sourceUrl;
    }

    await ctx.db.patch(args.recipeId, updates);
    return null;
  },
});

/**
 * Check if user is owner of a recipe
 */
async function checkOwnerPermission(
  ctx: any,
  recipeId: Id<'recipes'>,
  userId: Id<'users'>,
): Promise<void> {
  const recipe = await ctx.db.get(recipeId);
  if (!recipe) {
    throw new Error('Recipe not found');
  }

  if (recipe.createdBy === userId) {
    return;
  }

  const collaborator = await ctx.db
    .query('recipeCollaborators')
    .withIndex('by_recipe_user', (q: any) =>
      q.eq('recipeId', recipeId).eq('userId', userId),
    )
    .unique();

  if (collaborator && collaborator.role === 'owner') {
    return;
  }

  throw new Error('You must be the owner to perform this action');
}

/**
 * Check if the current user is the owner of a recipe
 */
export const isRecipeOwner = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    try {
      const userId = await getAuthenticatedUserId(ctx);
      await checkOwnerPermission(ctx, args.recipeId, userId);
      return true;
    } catch (error) {
      return false;
    }
  },
});

/**
 * Delete a recipe and all associated records
 */
export const deleteRecipe = mutation({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkOwnerPermission(ctx, args.recipeId, userId);

    // 1. Delete all recipe versions
    const versions = await ctx.db
      .query('recipeVersions')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();
    for (const version of versions) {
      await ctx.db.delete(version._id);
    }

    // 2. Delete all proposals
    // Query by recipeId using the compound index (can query by prefix fields)
    const proposals = await ctx.db
      .query('proposals')
      .withIndex('by_recipe_status', (q: any) =>
        q.eq('recipeId', args.recipeId),
      )
      .collect();
    for (const proposal of proposals) {
      await ctx.db.delete(proposal._id);
    }

    // 3. Delete all recipe threads
    const threads = await ctx.db
      .query('recipeThreads')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();
    for (const thread of threads) {
      await ctx.db.delete(thread._id);
    }

    // 4. Delete all recipe collaborators
    const collaborators = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_recipe_user', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();
    for (const collaborator of collaborators) {
      await ctx.db.delete(collaborator._id);
    }

    // 5. Delete all recipe images (and schedule R2 deletion)
    const images = await ctx.db
      .query('recipeImages')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();
    for (const image of images) {
      // Schedule R2 file deletion
      await ctx.scheduler.runAfter(0, internal.r2.deleteImage, {
        r2Key: image.r2Key,
      });
      // Delete image record
      await ctx.db.delete(image._id);
    }

    // 6. Finally, delete the recipe itself
    await ctx.db.delete(args.recipeId);

    return null;
  },
});
