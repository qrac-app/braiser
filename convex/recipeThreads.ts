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

  if (recipe.visibility === 'public') {
    return;
  }

  if (recipe.createdBy === userId) {
    return;
  }

  if (recipe.collaborators.includes(userId)) {
    return;
  }

  const collaborator = await ctx.db
    .query('recipeCollaborators')
    .withIndex('by_recipe_user', (q: any) =>
      q.eq('recipeId', recipeId).eq('userId', userId),
    )
    .unique();

  if (collaborator) {
    return;
  }

  if (recipe.visibility === 'shared') {
    throw new Error('You do not have permission to view this recipe');
  }

  throw new Error('You do not have permission to view this recipe');
}

/**
 * Create or get a recipe thread (link Convex Agent thread to recipe)
 */
export const createRecipeThread = mutation({
  args: {
    recipeId: v.id('recipes'),
    threadId: v.string(), // Convex Agent thread ID
  },
  returns: v.id('recipeThreads'),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkViewPermission(ctx, args.recipeId, userId);

    // Check if thread already exists
    const existing = await ctx.db
      .query('recipeThreads')
      .withIndex('by_thread', (q) => q.eq('threadId', args.threadId))
      .unique();

    if (existing) {
      // Verify that the existing thread belongs to the requested recipe
      if (existing.recipeId !== args.recipeId) {
        throw new Error(
          `Thread ${args.threadId} is already linked to a different recipe`,
        );
      }
      // Update lastMessageAt
      await ctx.db.patch(existing._id, {
        lastMessageAt: Date.now(),
      });
      return existing._id;
    }

    // Create new recipe thread link
    const now = Date.now();
    const recipeThreadId = await ctx.db.insert('recipeThreads', {
      recipeId: args.recipeId,
      threadId: args.threadId,
      createdBy: userId,
      createdAt: now,
      lastMessageAt: now,
    });

    return recipeThreadId;
  },
});

/**
 * Update last message timestamp for a recipe thread
 */
export const updateThreadLastMessage = mutation({
  args: {
    threadId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const recipeThread = await ctx.db
      .query('recipeThreads')
      .withIndex('by_thread', (q) => q.eq('threadId', args.threadId))
      .unique();

    if (recipeThread) {
      await ctx.db.patch(recipeThread._id, {
        lastMessageAt: Date.now(),
      });
    }

    return null;
  },
});

/**
 * Get all threads for a recipe
 */
export const getRecipeThreads = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.array(
    v.object({
      _id: v.id('recipeThreads'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      threadId: v.string(),
      createdBy: v.id('users'),
      createdAt: v.number(),
      lastMessageAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkViewPermission(ctx, args.recipeId, userId);

    const threads = await ctx.db
      .query('recipeThreads')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .order('desc')
      .collect();

    return threads;
  },
});

/**
 * Get recipe for a thread
 */
export const getRecipeForThread = query({
  args: {
    threadId: v.string(),
  },
  returns: v.union(
    v.object({
      recipeId: v.id('recipes'),
      recipeThreadId: v.id('recipeThreads'),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const recipeThread = await ctx.db
      .query('recipeThreads')
      .withIndex('by_thread', (q) => q.eq('threadId', args.threadId))
      .unique();

    if (!recipeThread) {
      return null;
    }

    // Check view permission
    await checkViewPermission(ctx, recipeThread.recipeId, userId);

    return {
      recipeId: recipeThread.recipeId,
      recipeThreadId: recipeThread._id,
    };
  },
});
