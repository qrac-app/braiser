import { v } from 'convex/values';
import { query } from './_generated/server';
import { authComponent } from './auth';
import type { Id } from './_generated/dataModel';

/**
 * Get authenticated user ID from users table, throwing if not authenticated
 */
async function getAuthenticatedUserId(ctx: any): Promise<Id<'users'>> {
  const authUser = await authComponent.getAuthUser(ctx);
  if (!authUser._id) {
    throw new Error('Invalid user session. Please log in again.');
  }

  // Look up user in users table by authId
  const user = await ctx.db
    .query('users')
    .withIndex('authId', (q: any) => q.eq('authId', authUser._id))
    .unique();

  if (!user) {
    throw new Error('User not found in users table');
  }

  return user._id;
}

/**
 * Get user statistics
 * Note: AI message count should be fetched separately using api.autumnFeatures.getAIChatUsage
 * since Autumn API calls require actions, not queries.
 */
export const getUserStats = query({
  args: {},
  returns: v.object({
    recipeCount: v.number(),
    collaboratorCount: v.number(),
  }),
  handler: async (ctx) => {
    const userId = await getAuthenticatedUserId(ctx);

    // Count recipes created by user
    const createdRecipes = await ctx.db
      .query('recipes')
      .withIndex('by_creator', (q: any) => q.eq('createdBy', userId))
      .collect();
    const recipeCount = createdRecipes.length;

    // Get all recipes where user is a collaborator
    const collaboratorRecords = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_user', (q: any) => q.eq('userId', userId))
      .collect();

    // Get unique recipe IDs where user collaborates
    const collaboratorRecipeIds = new Set(
      collaboratorRecords.map((r) => r.recipeId),
    );

    // Also include recipes where user is creator (they collaborate with others on their own recipes)
    createdRecipes.forEach((recipe) => {
      collaboratorRecipeIds.add(recipe._id);
    });

    // Get all unique collaborators from these recipes
    const uniqueCollaboratorIds = new Set<Id<'users'>>();

    // Get collaborators from recipeCollaborators table for these recipes
    for (const recipeId of collaboratorRecipeIds) {
      const recipeCollaborators = await ctx.db
        .query('recipeCollaborators')
        .withIndex('by_recipe_user', (q: any) => q.eq('recipeId', recipeId))
        .collect();

      recipeCollaborators.forEach((collab) => {
        if (collab.userId !== userId) {
          uniqueCollaboratorIds.add(collab.userId);
        }
      });

      // Also check recipe creators
      const recipe = await ctx.db.get(recipeId);
      if (recipe && recipe.createdBy !== userId) {
        uniqueCollaboratorIds.add(recipe.createdBy);
      }
    }

    const collaboratorCount = uniqueCollaboratorIds.size;

    return {
      recipeCount,
      collaboratorCount,
    };
  },
});

/**
 * Get list of unique collaborators for the current user
 */
export const getUserCollaborators = query({
  args: {},
  returns: v.array(
    v.object({
      userId: v.id('users'),
      name: v.string(),
      email: v.string(),
      avatar: v.optional(v.union(v.null(), v.string())),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthenticatedUserId(ctx);

    // Get all recipes where user is a collaborator
    const collaboratorRecords = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_user', (q: any) => q.eq('userId', userId))
      .collect();

    // Get unique recipe IDs where user collaborates
    const collaboratorRecipeIds = new Set(
      collaboratorRecords.map((r) => r.recipeId),
    );

    // Also include recipes created by user
    const createdRecipes = await ctx.db
      .query('recipes')
      .withIndex('by_creator', (q: any) => q.eq('createdBy', userId))
      .collect();

    createdRecipes.forEach((recipe) => {
      collaboratorRecipeIds.add(recipe._id);
    });

    // Get all unique collaborators from these recipes
    const uniqueCollaboratorMap = new Map<
      Id<'users'>,
      {
        userId: Id<'users'>;
        name: string;
        email: string;
        avatar?: string | null;
      }
    >();

    // Get collaborators from recipeCollaborators table for these recipes
    for (const recipeId of collaboratorRecipeIds) {
      const recipeCollaborators = await ctx.db
        .query('recipeCollaborators')
        .withIndex('by_recipe_user', (q: any) => q.eq('recipeId', recipeId))
        .collect();

      for (const collab of recipeCollaborators) {
        if (
          collab.userId !== userId &&
          !uniqueCollaboratorMap.has(collab.userId)
        ) {
          const user = await ctx.db.get(collab.userId);
          if (user) {
            uniqueCollaboratorMap.set(collab.userId, {
              userId: collab.userId,
              name: user.name,
              email: user.email,
              avatar: user.avatar,
            });
          }
        }
      }

      // Also check recipe creators
      const recipe = await ctx.db.get(recipeId);
      if (
        recipe &&
        recipe.createdBy !== userId &&
        !uniqueCollaboratorMap.has(recipe.createdBy)
      ) {
        const creator = await ctx.db.get(recipe.createdBy);
        if (creator) {
          uniqueCollaboratorMap.set(recipe.createdBy, {
            userId: recipe.createdBy,
            name: creator.name,
            email: creator.email,
            avatar: creator.avatar,
          });
        }
      }
    }

    return Array.from(uniqueCollaboratorMap.values());
  },
});
