import { v } from 'convex/values';
import { mutation, query } from './_generated/server';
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
 * Add a collaborator to a recipe
 */
export const addCollaborator = mutation({
  args: {
    recipeId: v.id('recipes'),
    userId: v.id('users'),
    role: v.union(v.literal('owner'), v.literal('editor'), v.literal('viewer')),
  },
  returns: v.id('recipeCollaborators'),
  handler: async (ctx, args) => {
    const currentUserId = await getAuthenticatedUserId(ctx);
    await checkOwnerPermission(ctx, args.recipeId, currentUserId);

    // Check if collaborator already exists
    const existing = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_recipe_user', (q) =>
        q.eq('recipeId', args.recipeId).eq('userId', args.userId),
      )
      .unique();

    if (existing) {
      // Update role
      await ctx.db.patch(existing._id, {
        role: args.role,
      });

      // Ensure recipe.collaborators array is in sync
      const recipe = await ctx.db.get(args.recipeId);
      if (recipe && !recipe.collaborators.includes(args.userId)) {
        await ctx.db.patch(args.recipeId, {
          collaborators: [...recipe.collaborators, args.userId],
        });
      }

      return existing._id;
    }

    // Verify user exists
    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new Error('User not found');
    }

    // Add to recipe's collaborators array if not already there
    const recipe = await ctx.db.get(args.recipeId);
    if (recipe && !recipe.collaborators.includes(args.userId)) {
      await ctx.db.patch(args.recipeId, {
        collaborators: [...recipe.collaborators, args.userId],
      });
    }

    // Create collaborator record
    const collaboratorId = await ctx.db.insert('recipeCollaborators', {
      recipeId: args.recipeId,
      userId: args.userId,
      role: args.role,
      addedAt: Date.now(),
      addedBy: currentUserId,
    });

    return collaboratorId;
  },
});

/**
 * Remove a collaborator from a recipe
 */
export const removeCollaborator = mutation({
  args: {
    recipeId: v.id('recipes'),
    userId: v.id('users'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const currentUserId = await getAuthenticatedUserId(ctx);
    await checkOwnerPermission(ctx, args.recipeId, currentUserId);

    // Don't allow removing the recipe creator
    const recipe = await ctx.db.get(args.recipeId);
    if (recipe && recipe.createdBy === args.userId) {
      throw new Error('Cannot remove the recipe creator');
    }

    // Remove from recipeCollaborators table
    const collaborator = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_recipe_user', (q: any) =>
        q.eq('recipeId', args.recipeId).eq('userId', args.userId),
      )
      .unique();

    if (collaborator) {
      await ctx.db.delete(collaborator._id);
    }

    // Remove from recipe's collaborators array
    if (recipe && recipe.collaborators.includes(args.userId)) {
      await ctx.db.patch(args.recipeId, {
        collaborators: recipe.collaborators.filter((id) => id !== args.userId),
      });
    }

    return null;
  },
});

/**
 * Update collaborator role
 */
export const updateCollaboratorRole = mutation({
  args: {
    recipeId: v.id('recipes'),
    userId: v.id('users'),
    role: v.union(v.literal('owner'), v.literal('editor'), v.literal('viewer')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const currentUserId = await getAuthenticatedUserId(ctx);
    await checkOwnerPermission(ctx, args.recipeId, currentUserId);

    const collaborator = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_recipe_user', (q: any) =>
        q.eq('recipeId', args.recipeId).eq('userId', args.userId),
      )
      .unique();

    if (!collaborator) {
      throw new Error('Collaborator not found');
    }

    await ctx.db.patch(collaborator._id, {
      role: args.role,
    });

    return null;
  },
});

/**
 * List collaborators for a recipe
 */
export const listCollaborators = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.array(
    v.object({
      userId: v.id('users'),
      role: v.union(
        v.literal('owner'),
        v.literal('editor'),
        v.literal('viewer'),
      ),
      addedAt: v.number(),
      user: v.object({
        name: v.string(),
        email: v.string(),
        avatar: v.optional(v.union(v.null(), v.string())),
      }),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    // Check view permission
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (
      recipe.visibility !== 'public' &&
      recipe.createdBy !== userId &&
      !recipe.collaborators.includes(userId)
    ) {
      const collaborator = await ctx.db
        .query('recipeCollaborators')
        .withIndex('by_recipe_user', (q: any) =>
          q.eq('recipeId', args.recipeId).eq('userId', userId),
        )
        .unique();
      if (!collaborator) {
        throw new Error('You do not have permission to view collaborators');
      }
    }

    // Get all collaborators
    const collaborators = await ctx.db
      .query('recipeCollaborators')
      .withIndex('by_recipe_user', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();

    // Also include recipe creator if not already in collaborators
    const creatorInList = collaborators.some(
      (c) => c.userId === recipe.createdBy,
    );

    const result = (
      await Promise.all(
        collaborators.map(async (c) => {
          const user = await ctx.db.get(c.userId);
          if (!user) {
            return null;
          }
          return {
            userId: c.userId,
            role: c.role,
            addedAt: c.addedAt,
            user: {
              name: user.name,
              email: user.email,
              avatar: user.avatar,
            },
          };
        }),
      )
    ).filter((item): item is NonNullable<typeof item> => item !== null);

    // Add creator if not in list
    if (!creatorInList) {
      const creator = await ctx.db.get(recipe.createdBy);
      if (creator) {
        result.unshift({
          userId: creator._id,
          role: 'owner' as const,
          addedAt: recipe.createdAt,
          user: {
            name: creator.name,
            email: creator.email,
            avatar: creator.avatar,
          },
        });
      }
    }

    return result;
  },
});
