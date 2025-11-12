import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

// The schema is entirely optional.
// You can delete this file (schema.ts) and the
// app will continue to work.
// The schema provides more precise TypeScript types.
export default defineSchema({
  tasks: defineTable({
    text: v.string(),
    completed: v.boolean(),
  }),
  users: defineTable({
    name: v.string(),
    email: v.string(),
    avatar: v.optional(v.union(v.null(), v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
    role: v.optional(v.union(v.null(), v.string())),
    authId: v.string(),
  })
    .index('email_name', ['email', 'name'])
    .index('name', ['name'])
    .index('authId', ['authId']),
  recipes: defineTable({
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
    // Recipe-level metadata (non-versioned): tags, cuisine, difficulty
    // This metadata is stored at the recipe level and does not change with versions.
    // Updated via updateRecipeMetadata mutation, not through proposals.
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
  })
    .index('by_creator', ['createdBy'])
    .index('by_updated', ['updatedAt'])
    .index('by_collaborator', ['collaborators'])
    .index('by_visibility', ['visibility']),
  recipeVersions: defineTable({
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
    // Version-level metadata (versioned): servings, prepTime, cookTime
    // This metadata is stored per version and can change between versions.
    // Updated via proposals with target='metadata', not via updateRecipeMetadata.
    // All values must be numbers (in minutes for times), not strings.
    metadata: v.optional(
      v.object({
        servings: v.optional(v.number()),
        prepTime: v.optional(v.number()),
        cookTime: v.optional(v.number()),
      }),
    ),
  })
    .index('by_recipe', ['recipeId', 'versionNumber'])
    .index('by_parent', ['parentVersionId'])
    .index('by_proposal', ['proposalId']),
  proposals: defineTable({
    recipeId: v.id('recipes'),
    threadId: v.string(), // Convex Agent thread ID
    agentMessageId: v.optional(v.string()), // Convex Agent message ID
    createdBy: v.id('users'),
    createdAt: v.number(),
    status: v.union(
      v.literal('pending'),
      v.literal('applied'),
      v.literal('rejected'),
      v.literal('merged'),
      v.literal('conflicted'),
      v.literal('expired'),
      v.literal('superseded'),
    ),
    appliedAt: v.optional(v.number()),
    appliedBy: v.optional(v.id('users')),
    appliedVersionId: v.optional(v.id('recipeVersions')),
    category: v.union(
      v.literal('ingredient'),
      v.literal('step'),
      v.literal('metadata'),
      v.literal('note'),
      v.literal('mixed'),
    ),
    operations: v.array(
      v.object({
        type: v.union(
          v.literal('add'),
          v.literal('modify'),
          v.literal('delete'),
          v.literal('reorder'),
        ),
        target: v.union(
          v.literal('ingredient'),
          v.literal('step'),
          v.literal('metadata'),
          v.literal('note'),
        ),
        targetId: v.optional(v.string()),
        position: v.optional(v.number()),
        // Data structure depends on target:
        // - ingredient: {id, name, amount?, unit?}
        // - step: {id, content}
        // - metadata: {servings?, prepTime?, cookTime?} (all numbers, not strings)
        // - note: {id, content}
        data: v.optional(v.any()), // Flexible object for new/modified content (not needed for delete/reorder)
        before: v.optional(v.any()), // Snapshot of previous state
      }),
    ),
    description: v.string(),
    rejectedOperations: v.optional(v.array(v.number())), // Indices of rejected operations
    appliedOperations: v.optional(v.array(v.number())), // Indices of applied operations
    conflictResolution: v.optional(
      v.object({
        strategy: v.union(v.literal('manual'), v.literal('auto-merge')),
        resolvedOperations: v.optional(v.array(v.any())),
      }),
    ),
  })
    .index('by_recipe_status', ['recipeId', 'status'])
    .index('by_thread', ['threadId'])
    .index('by_created', ['createdAt']),
  recipeThreads: defineTable({
    recipeId: v.id('recipes'),
    threadId: v.string(), // Convex Agent thread ID
    createdBy: v.id('users'),
    createdAt: v.number(),
    lastMessageAt: v.number(),
  })
    .index('by_recipe', ['recipeId', 'lastMessageAt'])
    .index('by_thread', ['threadId']),
  recipeCollaborators: defineTable({
    recipeId: v.id('recipes'),
    userId: v.id('users'),
    role: v.union(v.literal('owner'), v.literal('editor'), v.literal('viewer')),
    addedAt: v.number(),
    addedBy: v.id('users'),
  })
    .index('by_recipe_user', ['recipeId', 'userId'])
    .index('by_user', ['userId']),
  recipeImages: defineTable({
    recipeId: v.id('recipes'),
    r2Key: v.string(),
    filename: v.string(),
    contentType: v.string(),
    size: v.number(),
    uploadedBy: v.id('users'),
    uploadedAt: v.number(),
    order: v.number(),
  }).index('by_recipe', ['recipeId', 'order']),
});
