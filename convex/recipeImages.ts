import { v } from 'convex/values';
import { internal } from './_generated/api';
import { mutation, query } from './_generated/server';
import { getAuthenticatedUserId } from './authUtils';
import { getPublicR2Url } from './r2Public';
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
 * Get the maximum order value for images in a recipe
 */
async function getMaxOrder(ctx: any, recipeId: Id<'recipes'>): Promise<number> {
  const images = await ctx.db
    .query('recipeImages')
    .withIndex('by_recipe', (q: any) => q.eq('recipeId', recipeId))
    .collect();

  if (images.length === 0) {
    return 0;
  }

  return Math.max(...images.map((img: Doc<'recipeImages'>) => img.order));
}

/**
 * Get all images for a recipe
 */
export const getRecipeImages = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.array(
    v.object({
      _id: v.id('recipeImages'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      r2Key: v.string(),
      filename: v.string(),
      contentType: v.string(),
      size: v.number(),
      uploadedBy: v.id('users'),
      uploadedAt: v.number(),
      order: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkViewPermission(ctx, args.recipeId, userId);

    const images = await ctx.db
      .query('recipeImages')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();

    // Sort by order
    return images.sort(
      (a: Doc<'recipeImages'>, b: Doc<'recipeImages'>) => a.order - b.order,
    );
  },
});

/**
 * Add a new image to a recipe
 * This mutation stores the image metadata after the file has been uploaded to R2
 */
export const addRecipeImage = mutation({
  args: {
    recipeId: v.id('recipes'),
    r2Key: v.string(),
    filename: v.string(),
    contentType: v.string(),
    size: v.number(),
  },
  returns: v.object({
    imageId: v.id('recipeImages'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    // Check image limit (10 images per recipe)
    const existingImages = await ctx.db
      .query('recipeImages')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();

    if (existingImages.length >= 10) {
      throw new Error('Maximum of 10 images per recipe');
    }

    const now = Date.now();
    const maxOrder = await getMaxOrder(ctx, args.recipeId);
    const order = maxOrder + 1;

    // Insert image record
    const imageId = await ctx.db.insert('recipeImages', {
      recipeId: args.recipeId,
      r2Key: args.r2Key,
      filename: args.filename,
      contentType: args.contentType,
      size: args.size,
      uploadedBy: userId,
      uploadedAt: now,
      order,
    });

    // Update recipe's images array
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    const currentImages = recipe.images || [];
    const isFirstImage = existingImages.length === 0;

    // If this is the first image, automatically set it as primary
    const updates: any = {
      images: [...currentImages, imageId],
      updatedAt: now,
    };

    if (isFirstImage) {
      updates.primaryImageId = imageId;
    }

    await ctx.db.patch(args.recipeId, updates);

    return { imageId };
  },
});

/**
 * Delete an image from a recipe
 */
export const deleteRecipeImage = mutation({
  args: {
    imageId: v.id('recipeImages'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const image = await ctx.db.get(args.imageId);
    if (!image) {
      throw new Error('Image not found');
    }

    await checkEditPermission(ctx, image.recipeId, userId);

    // Delete from R2
    const deleteImageAction: any = internal.r2.deleteImage;
    await ctx.scheduler.runAfter(0, deleteImageAction, {
      r2Key: image.r2Key,
    });

    // Remove from recipe's images array
    const recipe = await ctx.db.get(image.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    const currentImages = recipe.images || [];
    const remainingImages = currentImages.filter(
      (id: Id<'recipeImages'>) => id !== args.imageId,
    );

    // Handle primary image cleanup
    let primaryImageId = recipe.primaryImageId;
    const isDeletingPrimary = recipe.primaryImageId === args.imageId;

    if (remainingImages.length === 0) {
      // No images remain, clear primary
      primaryImageId = undefined;
    } else if (remainingImages.length === 1) {
      // Only one image remains, set it as primary (regardless of which one was deleted)
      primaryImageId = remainingImages[0];
    } else if (isDeletingPrimary) {
      // Multiple images remain, but we're deleting the primary - set the next one by order as primary
      const remainingImageRecords = await Promise.all(
        remainingImages.map((id) => ctx.db.get(id)),
      );
      const sortedRemaining = remainingImageRecords
        .filter((img): img is Doc<'recipeImages'> => img !== null)
        .sort((a, b) => a.order - b.order);
      primaryImageId = sortedRemaining[0]?._id;
    }
    // If deleting a non-primary image and multiple images remain, keep current primary

    await ctx.db.patch(image.recipeId, {
      images: remainingImages,
      primaryImageId,
      updatedAt: Date.now(),
    });

    // Delete image record
    await ctx.db.delete(args.imageId);

    return null;
  },
});

/**
 * Reorder images for a recipe
 */
export const reorderRecipeImages = mutation({
  args: {
    recipeId: v.id('recipes'),
    imageIds: v.array(v.id('recipeImages')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    // Fetch the recipe with its images and primaryImageId
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    const existingImageIds = recipe.images || [];
    const primaryImageId = recipe.primaryImageId;

    // Validation: Ensure args.imageIds has the same length as recipe.images
    if (args.imageIds.length !== existingImageIds.length) {
      throw new Error(
        `Expected ${existingImageIds.length} image IDs, but received ${args.imageIds.length}`,
      );
    }

    // Validation: Check for duplicates in args.imageIds
    const uniqueImageIds = new Set(args.imageIds);
    if (uniqueImageIds.size !== args.imageIds.length) {
      throw new Error('Duplicate image IDs found in the provided array');
    }

    // Validation: Ensure the set of IDs exactly matches the existing recipe.images set
    const existingImageIdsSet = new Set(existingImageIds);
    const providedImageIdsSet = new Set(args.imageIds);

    // Check for missing IDs (in existing but not in provided)
    const missingIds = existingImageIds.filter(
      (id) => !providedImageIdsSet.has(id),
    );
    if (missingIds.length > 0) {
      throw new Error(
        `Missing image IDs: ${missingIds.join(', ')}. All existing image IDs must be included.`,
      );
    }

    // Check for extra IDs (in provided but not in existing)
    const extraIds = args.imageIds.filter((id) => !existingImageIdsSet.has(id));
    if (extraIds.length > 0) {
      throw new Error(
        `Extra image IDs: ${extraIds.join(', ')}. Only existing image IDs are allowed.`,
      );
    }

    // Verify all images belong to this recipe (additional safety check)
    for (const imageId of args.imageIds) {
      const image = await ctx.db.get(imageId);
      if (!image) {
        throw new Error(`Image ${imageId} not found`);
      }
      if (image.recipeId !== args.recipeId) {
        throw new Error(
          `Image ${imageId} does not belong to recipe ${args.recipeId}`,
        );
      }
    }

    // Handle primaryImageId: if it would become orphaned, adjust it to the first image in the new order
    let updatedPrimaryImageId = primaryImageId;
    if (
      primaryImageId !== undefined &&
      !providedImageIdsSet.has(primaryImageId)
    ) {
      // Primary image would be orphaned, set it to the first image in the new order
      updatedPrimaryImageId = args.imageIds[0];
    }

    // Update order for each image
    for (let i = 0; i < args.imageIds.length; i++) {
      await ctx.db.patch(args.imageIds[i], {
        order: i + 1,
      });
    }

    // Update recipe's images array to match new order and handle primaryImageId if needed
    const updates: any = {
      images: args.imageIds,
      updatedAt: Date.now(),
    };

    if (updatedPrimaryImageId !== primaryImageId) {
      updates.primaryImageId = updatedPrimaryImageId;
    }

    await ctx.db.patch(args.recipeId, updates);

    return null;
  },
});

/**
 * Update the filename of an image
 */
export const updateImageFilename = mutation({
  args: {
    imageId: v.id('recipeImages'),
    filename: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    // Validate filename
    const trimmedFilename = args.filename.trim();
    if (trimmedFilename.length === 0) {
      throw new Error('Filename cannot be empty');
    }
    if (trimmedFilename.length > 255) {
      throw new Error('Filename must be 255 characters or less');
    }

    const image = await ctx.db.get(args.imageId);
    if (!image) {
      throw new Error('Image not found');
    }

    await checkEditPermission(ctx, image.recipeId, userId);

    // Update only the filename field
    await ctx.db.patch(args.imageId, {
      filename: trimmedFilename,
    });

    return null;
  },
});

/**
 * Get a single image by ID (for internal use)
 */
export const getImage = query({
  args: {
    imageId: v.id('recipeImages'),
  },
  returns: v.union(
    v.object({
      _id: v.id('recipeImages'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      r2Key: v.string(),
      filename: v.string(),
      contentType: v.string(),
      size: v.number(),
      uploadedBy: v.id('users'),
      uploadedAt: v.number(),
      order: v.number(),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const image = await ctx.db.get(args.imageId);
    if (!image) {
      return null;
    }

    await checkViewPermission(ctx, image.recipeId, userId);

    return image;
  },
});

/**
 * Set the primary image for a recipe
 */
export const setPrimaryImage = mutation({
  args: {
    recipeId: v.id('recipes'),
    imageId: v.optional(v.id('recipeImages')),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkEditPermission(ctx, args.recipeId, userId);

    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    // If imageId is provided, validate it belongs to this recipe
    if (args.imageId !== undefined) {
      const image = await ctx.db.get(args.imageId);
      if (!image) {
        throw new Error('Image not found');
      }
      if (image.recipeId !== args.recipeId) {
        throw new Error('Image does not belong to this recipe');
      }
    }

    // Update primary image (or clear it if imageId is undefined)
    await ctx.db.patch(args.recipeId, {
      primaryImageId: args.imageId,
      updatedAt: Date.now(),
    });

    return null;
  },
});

/**
 * Get the public URL for viewing an image
 * Returns a direct public URL (no presigned URL needed for public buckets)
 */
export const getImageUrl = query({
  args: {
    imageId: v.id('recipeImages'),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args): Promise<string | null> => {
    const userId = await getAuthenticatedUserId(ctx);

    const image = await ctx.db.get(args.imageId);
    if (!image) {
      return null;
    }

    // Check view permission
    await checkViewPermission(ctx, image.recipeId, userId);

    // Construct public URL directly
    return getPublicR2Url(image.r2Key);
  },
});

/**
 * Get public URLs for all images in a recipe
 * More efficient than calling getImageUrl for each image individually
 */
export const getRecipeImageUrls = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.object({
    imageUrls: v.array(
      v.object({
        imageId: v.id('recipeImages'),
        url: v.string(),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    await checkViewPermission(ctx, args.recipeId, userId);

    const images = await ctx.db
      .query('recipeImages')
      .withIndex('by_recipe', (q: any) => q.eq('recipeId', args.recipeId))
      .collect();

    const imageUrls = images.map((image) => ({
      imageId: image._id,
      url: getPublicR2Url(image.r2Key),
    }));

    return { imageUrls };
  },
});

/**
 * Get primary image URLs for multiple recipes
 * Used for dashboard and search results
 */
export const getRecipesPrimaryImageUrls = query({
  args: {
    recipeIds: v.array(v.id('recipes')),
  },
  returns: v.array(
    v.object({
      recipeId: v.id('recipes'),
      url: v.union(v.string(), v.null()),
    }),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const results: Array<{
      recipeId: Id<'recipes'>;
      url: string | null;
    }> = [];

    for (const recipeId of args.recipeIds) {
      try {
        // Check view permission
        await checkViewPermission(ctx, recipeId, userId);

        const recipe = await ctx.db.get(recipeId);
        if (!recipe || !recipe.primaryImageId) {
          results.push({ recipeId, url: null });
          continue;
        }

        const image = await ctx.db.get(recipe.primaryImageId);
        if (!image) {
          results.push({ recipeId, url: null });
          continue;
        }

        results.push({
          recipeId,
          url: getPublicR2Url(image.r2Key),
        });
      } catch (error) {
        // If permission check fails, return null for this recipe
        results.push({ recipeId, url: null });
      }
    }

    return results;
  },
});
