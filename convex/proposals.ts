import { v } from 'convex/values';
import { internalMutation, mutation, query } from './_generated/server';
import { components } from './_generated/api';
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
    throw new Error('Not allowed to view recipe');
  }

  // Private recipes: only creator and explicit collaborators
  throw new Error('Not allowed to view recipe');
}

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
 * Apply a single operation to a recipe version state
 */
function applyOperation(
  operation: {
    type: 'add' | 'modify' | 'delete' | 'reorder';
    target: 'ingredient' | 'step' | 'metadata' | 'note';
    targetId?: string;
    position?: number;
    data?: any;
    before?: any;
  },
  currentState: {
    ingredients: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    steps: Array<{
      id: string;
      content: string;
      order: number;
    }>;
    notes?: Array<{
      id: string;
      content: string;
      order: number;
    }>;
    metadata?: {
      servings?: number;
      prepTime?: number;
      cookTime?: number;
    };
  },
): typeof currentState {
  const newState = {
    ingredients: [...currentState.ingredients],
    steps: [...currentState.steps],
    notes: currentState.notes ? [...currentState.notes] : undefined,
    metadata: currentState.metadata ? { ...currentState.metadata } : undefined,
  };

  if (operation.target === 'ingredient') {
    if (operation.type === 'add') {
      const newIngredient = {
        id: operation.data.id || `ingredient-${Date.now()}`,
        name: operation.data.name,
        amount:
          operation.data.amount !== undefined
            ? String(operation.data.amount)
            : undefined,
        unit: operation.data.unit,
        order: operation.position || 0,
      };
      newState.ingredients.push(newIngredient);
      // Sort by order
      newState.ingredients.sort((a, b) => a.order - b.order);
    } else if (operation.type === 'modify' && operation.targetId) {
      const index = newState.ingredients.findIndex(
        (i) => i.id === operation.targetId,
      );
      if (index !== -1) {
        const updatedData: any = { ...operation.data };
        // Convert amount to string if it's a number
        if (
          updatedData.amount !== undefined &&
          typeof updatedData.amount !== 'string'
        ) {
          updatedData.amount = String(updatedData.amount);
        }
        newState.ingredients[index] = {
          ...newState.ingredients[index],
          ...updatedData,
        };
      }
    } else if (operation.type === 'delete' && operation.targetId) {
      newState.ingredients = newState.ingredients.filter(
        (i) => i.id !== operation.targetId,
      );
    } else if (operation.type === 'reorder' && operation.targetId) {
      const index = newState.ingredients.findIndex(
        (i) => i.id === operation.targetId,
      );
      if (index !== -1 && operation.position !== undefined) {
        newState.ingredients[index].order = operation.position;
        newState.ingredients.sort((a, b) => a.order - b.order);
      }
    }
  } else if (operation.target === 'step') {
    if (operation.type === 'add') {
      const newStep = {
        id: operation.data.id || `step-${Date.now()}`,
        content: operation.data.content,
        order: operation.position || 0,
      };
      newState.steps.push(newStep);
      newState.steps.sort((a, b) => a.order - b.order);
    } else if (operation.type === 'modify' && operation.targetId) {
      const index = newState.steps.findIndex(
        (s) => s.id === operation.targetId,
      );
      if (index !== -1) {
        // Preserve order if not explicitly provided in operation.data
        const existingOrder = newState.steps[index].order;
        const modifiedData = { ...operation.data };
        // Only update order if it's explicitly provided and is a valid number in operation.data
        if (
          !('order' in operation.data) ||
          operation.data.order === undefined
        ) {
          modifiedData.order = existingOrder;
        }
        newState.steps[index] = {
          ...newState.steps[index],
          ...modifiedData,
        };
      }
    } else if (operation.type === 'delete' && operation.targetId) {
      newState.steps = newState.steps.filter(
        (s) => s.id !== operation.targetId,
      );
    } else if (operation.type === 'reorder' && operation.targetId) {
      const index = newState.steps.findIndex(
        (s) => s.id === operation.targetId,
      );
      if (index !== -1 && operation.position !== undefined) {
        newState.steps[index].order = operation.position;
        newState.steps.sort((a, b) => a.order - b.order);
      }
    }
  } else if (operation.target === 'note') {
    if (operation.type === 'add') {
      const newNote = {
        id: operation.data.id || `note-${Date.now()}`,
        content: operation.data.content,
        order: operation.position || 0,
      };
      if (!newState.notes) {
        newState.notes = [];
      }
      newState.notes.push(newNote);
      newState.notes.sort((a, b) => a.order - b.order);
    } else if (operation.type === 'modify' && operation.targetId) {
      if (!newState.notes) {
        newState.notes = [];
      }
      const index = newState.notes.findIndex(
        (n) => n.id === operation.targetId,
      );
      if (index !== -1) {
        // Preserve order if not explicitly provided in operation.data
        const existingOrder = newState.notes[index].order;
        const modifiedData = { ...operation.data };
        // Only update order if it's explicitly provided and is a valid number in operation.data
        if (
          !('order' in operation.data) ||
          operation.data.order === undefined
        ) {
          modifiedData.order = existingOrder;
        }
        newState.notes[index] = {
          ...newState.notes[index],
          ...modifiedData,
        };
      }
    } else if (operation.type === 'delete' && operation.targetId) {
      if (newState.notes) {
        newState.notes = newState.notes.filter(
          (n) => n.id !== operation.targetId,
        );
        if (newState.notes.length === 0) {
          newState.notes = undefined;
        }
      }
    } else if (operation.type === 'reorder' && operation.targetId) {
      if (newState.notes) {
        const index = newState.notes.findIndex(
          (n) => n.id === operation.targetId,
        );
        if (index !== -1 && operation.position !== undefined) {
          newState.notes[index].order = operation.position;
          newState.notes.sort((a, b) => a.order - b.order);
        }
      }
    }
  }

  if (operation.target === 'metadata') {
    if (operation.type === 'add' || operation.type === 'modify') {
      // Filter to only include valid version metadata fields
      // With proper schemas, all values should already be numbers
      const validMetadataFields = ['servings', 'prepTime', 'cookTime'] as const;
      const filteredData: {
        servings?: number;
        prepTime?: number;
        cookTime?: number;
      } = {};
      for (const key of validMetadataFields) {
        if (operation.data[key] !== undefined) {
          const value = operation.data[key];
          // Validate that value is a number (schemas should enforce this, but add runtime check)
          if (typeof value === 'number' && !isNaN(value)) {
            filteredData[key] = value;
          } else {
            throw new Error(
              `Invalid metadata value for ${key}: expected number, got ${typeof value}. Version metadata (servings, prepTime, cookTime) must be numbers, not strings.`,
            );
          }
        }
      }
      newState.metadata = {
        ...(newState.metadata || {}),
        ...filteredData,
      };
    } else if (operation.type === 'delete') {
      newState.metadata = undefined;
    }
  }

  return newState;
}

/**
 * Merge multiple proposals into a unified state with diff metadata
 */
function mergeProposedState(
  currentState: {
    ingredients: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    steps: Array<{
      id: string;
      content: string;
      order: number;
    }>;
    notes?: Array<{
      id: string;
      content: string;
      order: number;
    }>;
    metadata?: {
      servings?: number;
      prepTime?: number;
      cookTime?: number;
    };
  },
  proposals: Array<{
    _id: Id<'proposals'>;
    createdAt: number;
    operations: Array<{
      type: 'add' | 'modify' | 'delete' | 'reorder';
      target: 'ingredient' | 'step' | 'metadata' | 'note';
      targetId?: string;
      position?: number;
      data?: any;
      before?: any;
    }>;
    rejectedOperations?: Array<number>;
    appliedOperations?: Array<number>;
  }>,
): {
  state: typeof currentState;
  diffMetadata: {
    ingredients: Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >;
    steps: Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >;
    notes: Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >;
    metadata: Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >;
  };
} {
  // Sort proposals by creation time (earliest first)
  const sortedProposals = [...proposals].sort(
    (a, b) => a.createdAt - b.createdAt,
  );

  const mergedState = {
    ingredients: [...currentState.ingredients],
    steps: [...currentState.steps],
    notes: currentState.notes ? [...currentState.notes] : undefined,
    metadata: currentState.metadata ? { ...currentState.metadata } : undefined,
  };

  const diffMetadata = {
    ingredients: new Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >(),
    steps: new Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >(),
    notes: new Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >(),
    metadata: new Map<
      string,
      {
        type: 'add' | 'modify' | 'delete';
        proposalId: Id<'proposals'>;
        operationIndex: number;
        before?: any;
      }
    >(),
  };

  // Track original state for deletions
  const originalIngredients = new Map(
    currentState.ingredients.map((ing) => [ing.id, { ...ing }]),
  );
  const originalSteps = new Map(
    currentState.steps.map((step) => [step.id, { ...step }]),
  );
  const originalNotes = new Map(
    (currentState.notes || []).map((note) => [note.id, { ...note }]),
  );

  // Apply each proposal's operations
  for (const proposal of sortedProposals) {
    const rejectedOps = new Set(proposal.rejectedOperations || []);
    const appliedOps = new Set(proposal.appliedOperations || []);

    for (let opIndex = 0; opIndex < proposal.operations.length; opIndex++) {
      // Skip rejected or already applied operations
      if (rejectedOps.has(opIndex) || appliedOps.has(opIndex)) {
        continue;
      }

      const operation = proposal.operations[opIndex];

      if (operation.target === 'ingredient') {
        if (operation.type === 'add') {
          // Defensive check: ensure name exists (should be caught by validation, but handle gracefully)
          if (
            !operation.data?.name ||
            typeof operation.data.name !== 'string' ||
            operation.data.name.trim().length === 0
          ) {
            console.error(
              `Skipping invalid ingredient operation: missing or empty name`,
              {
                proposalId: proposal._id,
                operationIndex: opIndex,
                data: operation.data,
              },
            );
            continue; // Skip this operation
          }
          const newIngredient = {
            id: operation.data.id || `ingredient-${Date.now()}-${opIndex}`,
            name: operation.data.name,
            amount:
              operation.data.amount !== undefined
                ? String(operation.data.amount)
                : undefined,
            unit: operation.data.unit,
            order: operation.position || 0,
          };
          mergedState.ingredients.push(newIngredient);
          mergedState.ingredients.sort((a, b) => a.order - b.order);
          diffMetadata.ingredients.set(newIngredient.id, {
            type: 'add',
            proposalId: proposal._id,
            operationIndex: opIndex,
          });
        } else if (operation.type === 'modify' && operation.targetId) {
          const index = mergedState.ingredients.findIndex(
            (i) => i.id === operation.targetId,
          );
          if (index !== -1) {
            const before = { ...mergedState.ingredients[index] };
            const updatedData: any = { ...operation.data };
            // Convert amount to string if it's a number
            if (
              updatedData.amount !== undefined &&
              typeof updatedData.amount !== 'string'
            ) {
              updatedData.amount = String(updatedData.amount);
            }
            mergedState.ingredients[index] = {
              ...mergedState.ingredients[index],
              ...updatedData,
            };
            diffMetadata.ingredients.set(operation.targetId, {
              type: 'modify',
              proposalId: proposal._id,
              operationIndex: opIndex,
              before,
            });
          }
        } else if (operation.type === 'delete' && operation.targetId) {
          const before = originalIngredients.get(operation.targetId);
          mergedState.ingredients = mergedState.ingredients.filter(
            (i) => i.id !== operation.targetId,
          );
          diffMetadata.ingredients.set(operation.targetId, {
            type: 'delete',
            proposalId: proposal._id,
            operationIndex: opIndex,
            before,
          });
        } else if (operation.type === 'reorder' && operation.targetId) {
          const index = mergedState.ingredients.findIndex(
            (i) => i.id === operation.targetId,
          );
          if (index !== -1 && operation.position !== undefined) {
            mergedState.ingredients[index].order = operation.position;
            mergedState.ingredients.sort((a, b) => a.order - b.order);
            // Reorder is treated as modify for diff purposes
            if (!diffMetadata.ingredients.has(operation.targetId)) {
              diffMetadata.ingredients.set(operation.targetId, {
                type: 'modify',
                proposalId: proposal._id,
                operationIndex: opIndex,
              });
            }
          }
        }
      } else if (operation.target === 'step') {
        if (operation.type === 'add') {
          // Defensive check: ensure content exists (should be caught by validation, but handle gracefully)
          if (
            !operation.data?.content ||
            typeof operation.data.content !== 'string' ||
            operation.data.content.trim().length === 0
          ) {
            console.error(
              `Skipping invalid step operation: missing or empty content`,
              {
                proposalId: proposal._id,
                operationIndex: opIndex,
                data: operation.data,
              },
            );
            continue; // Skip this operation
          }
          const newStep = {
            id: operation.data.id || `step-${Date.now()}-${opIndex}`,
            content: operation.data.content,
            order: operation.position || 0,
          };
          mergedState.steps.push(newStep);
          mergedState.steps.sort((a, b) => a.order - b.order);
          diffMetadata.steps.set(newStep.id, {
            type: 'add',
            proposalId: proposal._id,
            operationIndex: opIndex,
          });
        } else if (operation.type === 'modify' && operation.targetId) {
          const index = mergedState.steps.findIndex(
            (s) => s.id === operation.targetId,
          );
          if (index !== -1) {
            const before = { ...mergedState.steps[index] };
            // Preserve order if not explicitly provided in operation.data
            const existingOrder = mergedState.steps[index].order;
            const modifiedData = { ...operation.data };
            // Only update order if it's explicitly provided and is a valid number in operation.data
            if (
              !('order' in operation.data) ||
              operation.data.order === undefined
            ) {
              modifiedData.order = existingOrder;
            }
            mergedState.steps[index] = {
              ...mergedState.steps[index],
              ...modifiedData,
            };
            diffMetadata.steps.set(operation.targetId, {
              type: 'modify',
              proposalId: proposal._id,
              operationIndex: opIndex,
              before,
            });
          }
        } else if (operation.type === 'delete' && operation.targetId) {
          const before = originalSteps.get(operation.targetId);
          mergedState.steps = mergedState.steps.filter(
            (s) => s.id !== operation.targetId,
          );
          diffMetadata.steps.set(operation.targetId, {
            type: 'delete',
            proposalId: proposal._id,
            operationIndex: opIndex,
            before,
          });
        } else if (operation.type === 'reorder' && operation.targetId) {
          const index = mergedState.steps.findIndex(
            (s) => s.id === operation.targetId,
          );
          if (index !== -1 && operation.position !== undefined) {
            mergedState.steps[index].order = operation.position;
            mergedState.steps.sort((a, b) => a.order - b.order);
            if (!diffMetadata.steps.has(operation.targetId)) {
              diffMetadata.steps.set(operation.targetId, {
                type: 'modify',
                proposalId: proposal._id,
                operationIndex: opIndex,
              });
            }
          }
        }
      } else if (operation.target === 'note') {
        if (operation.type === 'add') {
          const newNote = {
            id: operation.data.id || `note-${Date.now()}-${opIndex}`,
            content: operation.data.content,
            order: operation.position || 0,
          };
          if (!mergedState.notes) {
            mergedState.notes = [];
          }
          mergedState.notes.push(newNote);
          mergedState.notes.sort((a, b) => a.order - b.order);
          diffMetadata.notes.set(newNote.id, {
            type: 'add',
            proposalId: proposal._id,
            operationIndex: opIndex,
          });
        } else if (operation.type === 'modify' && operation.targetId) {
          if (!mergedState.notes) {
            mergedState.notes = [];
          }
          const index = mergedState.notes.findIndex(
            (n) => n.id === operation.targetId,
          );
          if (index !== -1) {
            const before = { ...mergedState.notes[index] };
            // Preserve order if not explicitly provided in operation.data
            const existingOrder = mergedState.notes[index].order;
            const modifiedData = { ...operation.data };
            // Only update order if it's explicitly provided and is a valid number in operation.data
            if (
              !('order' in operation.data) ||
              operation.data.order === undefined
            ) {
              modifiedData.order = existingOrder;
            }
            mergedState.notes[index] = {
              ...mergedState.notes[index],
              ...modifiedData,
            };
            diffMetadata.notes.set(operation.targetId, {
              type: 'modify',
              proposalId: proposal._id,
              operationIndex: opIndex,
              before,
            });
          }
        } else if (operation.type === 'delete' && operation.targetId) {
          const before = originalNotes.get(operation.targetId);
          if (mergedState.notes) {
            mergedState.notes = mergedState.notes.filter(
              (n) => n.id !== operation.targetId,
            );
            if (mergedState.notes.length === 0) {
              mergedState.notes = undefined;
            }
          }
          diffMetadata.notes.set(operation.targetId, {
            type: 'delete',
            proposalId: proposal._id,
            operationIndex: opIndex,
            before,
          });
        } else if (operation.type === 'reorder' && operation.targetId) {
          if (mergedState.notes) {
            const index = mergedState.notes.findIndex(
              (n) => n.id === operation.targetId,
            );
            if (index !== -1 && operation.position !== undefined) {
              mergedState.notes[index].order = operation.position;
              mergedState.notes.sort((a, b) => a.order - b.order);
              if (!diffMetadata.notes.has(operation.targetId)) {
                diffMetadata.notes.set(operation.targetId, {
                  type: 'modify',
                  proposalId: proposal._id,
                  operationIndex: opIndex,
                });
              }
            }
          }
        }
      }

      if (operation.target === 'metadata') {
        if (operation.type === 'add' || operation.type === 'modify') {
          const before = mergedState.metadata
            ? { ...mergedState.metadata }
            : undefined;
          // Filter to only include valid version metadata fields
          // With proper schemas, all values should already be numbers
          const validMetadataFields = [
            'servings',
            'prepTime',
            'cookTime',
          ] as const;
          const filteredData: {
            servings?: number;
            prepTime?: number;
            cookTime?: number;
          } = {};
          for (const key of validMetadataFields) {
            if (operation.data[key] !== undefined) {
              const value = operation.data[key];
              // Validate that value is a number (schemas should enforce this, but add runtime check)
              if (typeof value === 'number' && !isNaN(value)) {
                filteredData[key] = value;
              } else {
                throw new Error(
                  `Invalid metadata value for ${key}: expected number, got ${typeof value}. Version metadata (servings, prepTime, cookTime) must be numbers, not strings.`,
                );
              }
            }
          }
          mergedState.metadata = {
            ...(mergedState.metadata || {}),
            ...filteredData,
          };
          // Track changes for each metadata field
          for (const key of validMetadataFields) {
            if (filteredData[key] !== undefined) {
              diffMetadata.metadata.set(key, {
                type: before?.[key] !== undefined ? 'modify' : 'add',
                proposalId: proposal._id,
                operationIndex: opIndex,
                before: before?.[key],
              });
            }
          }
        } else if (operation.type === 'delete') {
          const before = mergedState.metadata
            ? { ...mergedState.metadata }
            : undefined;
          mergedState.metadata = undefined;
          if (before) {
            for (const key of Object.keys(before)) {
              diffMetadata.metadata.set(key, {
                type: 'delete',
                proposalId: proposal._id,
                operationIndex: opIndex,
                before: before[key as keyof typeof before],
              });
            }
          }
        }
      }
    }
  }

  return { state: mergedState, diffMetadata };
}

/**
 * Internal mutation for agent to create proposals
 */
export const createProposalForAgent = internalMutation({
  args: {
    recipeId: v.id('recipes'),
    threadId: v.string(),
    agentMessageId: v.optional(v.string()),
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
        data: v.optional(v.any()), // Not needed for delete/reorder operations
        before: v.optional(v.any()),
      }),
    ),
    description: v.string(),
  },
  returns: v.id('proposals'),
  handler: async (ctx, args) => {
    // Get user ID from thread context
    const thread = await ctx.runQuery(components.agent.threads.getThread, {
      threadId: args.threadId,
    });
    if (!thread?.userId) {
      throw new Error('Thread not found or invalid');
    }

    // Look up user in users table
    const user = await ctx.db
      .query('users')
      .withIndex('authId', (q: any) => q.eq('authId', thread.userId))
      .unique();

    if (!user) {
      throw new Error('User not found');
    }

    // Validate recipe exists and caller can view it
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (
      recipe.visibility !== 'public' &&
      recipe.createdBy !== user._id &&
      !recipe.collaborators.includes(user._id)
    ) {
      const collaborator = await ctx.db
        .query('recipeCollaborators')
        .withIndex('by_recipe_user', (q: any) =>
          q.eq('recipeId', args.recipeId).eq('userId', user._id),
        )
        .unique();
      if (!collaborator) {
        throw new Error(
          'You do not have permission to create proposals for this recipe',
        );
      }
    }

    // Validate operations
    if (args.operations.length === 0) {
      throw new Error('Proposal must have at least one operation');
    }

    const proposalId = await ctx.db.insert('proposals', {
      recipeId: args.recipeId,
      threadId: args.threadId,
      agentMessageId: args.agentMessageId,
      createdBy: user._id,
      createdAt: Date.now(),
      status: 'pending',
      category: args.category,
      operations: args.operations,
      description: args.description,
    });

    return proposalId;
  },
});

/**
 * Create a proposal from AI-generated structured data
 */
export const createProposal = mutation({
  args: {
    recipeId: v.id('recipes'),
    threadId: v.string(),
    agentMessageId: v.optional(v.string()),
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
        data: v.optional(v.any()), // Not needed for delete/reorder operations
        before: v.optional(v.any()),
      }),
    ),
    description: v.string(),
  },
  returns: v.id('proposals'),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    // Check view permission (users can create proposals even if they can't edit)
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    await checkViewPermission(ctx, args.recipeId, userId);

    // Validate operations
    if (args.operations.length === 0) {
      throw new Error('Proposal must have at least one operation');
    }

    const proposalId = await ctx.db.insert('proposals', {
      recipeId: args.recipeId,
      threadId: args.threadId,
      agentMessageId: args.agentMessageId,
      createdBy: userId,
      createdAt: Date.now(),
      status: 'pending',
      category: args.category,
      operations: args.operations,
      description: args.description,
    });

    return proposalId;
  },
});

/**
 * Get a proposal by ID
 */
export const getProposal = query({
  args: {
    proposalId: v.id('proposals'),
  },
  returns: v.union(
    v.object({
      _id: v.id('proposals'),
      _creationTime: v.number(),
      recipeId: v.id('recipes'),
      threadId: v.string(),
      agentMessageId: v.optional(v.string()),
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
      operations: v.array(v.any()),
      description: v.string(),
      rejectedOperations: v.optional(v.array(v.number())),
      appliedOperations: v.optional(v.array(v.number())),
      conflictResolution: v.optional(v.any()),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) {
      return null;
    }

    // Check view permission on recipe
    const recipe = await ctx.db.get(proposal.recipeId);
    if (!recipe) {
      return null;
    }

    // Basic view permission check (simplified)
    if (
      recipe.visibility !== 'public' &&
      recipe.createdBy !== userId &&
      !recipe.collaborators.includes(userId)
    ) {
      const collaborator = await ctx.db
        .query('recipeCollaborators')
        .withIndex('by_recipe_user', (q: any) =>
          q.eq('recipeId', proposal.recipeId).eq('userId', userId),
        )
        .unique();
      if (!collaborator) {
        throw new Error('You do not have permission to view this proposal');
      }
    }

    return proposal;
  },
});

/**
 * List proposals for a recipe
 */
export const listProposals = query({
  args: {
    recipeId: v.id('recipes'),
    status: v.optional(
      v.union(
        v.literal('pending'),
        v.literal('applied'),
        v.literal('rejected'),
        v.literal('merged'),
        v.literal('conflicted'),
        v.literal('expired'),
        v.literal('superseded'),
      ),
    ),
  },
  returns: v.array(
    v.object({
      _id: v.id('proposals'),
      _creationTime: v.number(),
      threadId: v.string(),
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
      category: v.union(
        v.literal('ingredient'),
        v.literal('step'),
        v.literal('metadata'),
        v.literal('note'),
        v.literal('mixed'),
      ),
      description: v.string(),
      appliedVersionId: v.optional(v.id('recipeVersions')),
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
        }),
      ),
    }),
  ),
  handler: async (ctx, args) => {
    try {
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
          .withIndex('by_recipe_user', (q) =>
            q.eq('recipeId', args.recipeId).eq('userId', userId),
          )
          .unique();
        if (!collaborator) {
          throw new Error(
            'You do not have permission to view proposals for this recipe',
          );
        }
      }

      let proposalsQuery = ctx.db
        .query('proposals')
        .withIndex('by_recipe_status', (q: any) =>
          q.eq('recipeId', args.recipeId),
        );

      if (args.status) {
        proposalsQuery = proposalsQuery.filter((q: any) =>
          q.eq(q.field('status'), args.status),
        );
      }

      const proposals = await proposalsQuery.order('desc').collect();

      return proposals.map((p) => ({
        _id: p._id,
        _creationTime: p._creationTime,
        threadId: p.threadId,
        createdBy: p.createdBy,
        createdAt: p.createdAt,
        status: p.status,
        category: p.category,
        description: p.description,
        appliedVersionId: p.appliedVersionId,
        operations: p.operations.map((op) => ({
          type: op.type,
          target: op.target,
          targetId: op.targetId,
          position: op.position,
        })),
      }));
    } catch (error) {
      // Handle unauthenticated state gracefully (e.g., during sign-out)
      // Return empty array instead of throwing to prevent errors during auth transitions
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      if (
        errorMessage.includes('Unauthenticated') ||
        errorMessage.includes('Invalid user session')
      ) {
        return [];
      }
      // Re-throw unexpected errors
      throw error;
    }
  },
});

/**
 * Get proposed recipe state with all pending proposals merged
 */
export const getProposedRecipeState = query({
  args: {
    recipeId: v.id('recipes'),
  },
  returns: v.object({
    currentState: v.object({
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
    proposedState: v.object({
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
    diffMetadata: v.object({
      ingredients: v.array(
        v.object({
          itemId: v.string(),
          type: v.union(
            v.literal('add'),
            v.literal('modify'),
            v.literal('delete'),
          ),
          proposalId: v.id('proposals'),
          operationIndex: v.number(),
          before: v.optional(v.any()),
        }),
      ),
      steps: v.array(
        v.object({
          itemId: v.string(),
          type: v.union(
            v.literal('add'),
            v.literal('modify'),
            v.literal('delete'),
          ),
          proposalId: v.id('proposals'),
          operationIndex: v.number(),
          before: v.optional(v.any()),
        }),
      ),
      notes: v.array(
        v.object({
          itemId: v.string(),
          type: v.union(
            v.literal('add'),
            v.literal('modify'),
            v.literal('delete'),
          ),
          proposalId: v.id('proposals'),
          operationIndex: v.number(),
          before: v.optional(v.any()),
        }),
      ),
      metadata: v.array(
        v.object({
          field: v.string(),
          type: v.union(
            v.literal('add'),
            v.literal('modify'),
            v.literal('delete'),
          ),
          proposalId: v.id('proposals'),
          operationIndex: v.number(),
          before: v.optional(v.any()),
        }),
      ),
    }),
  }),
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
        throw new Error(
          'You do not have permission to view proposals for this recipe',
        );
      }
    }

    // Get current version
    if (!recipe.currentVersionId) {
      throw new Error('Recipe has no current version');
    }

    const currentVersion = await ctx.db.get(recipe.currentVersionId);
    if (!currentVersion) {
      throw new Error('Current version not found');
    }

    const currentState = {
      ingredients: currentVersion.ingredients,
      steps: currentVersion.steps,
      notes: currentVersion.notes,
      metadata: currentVersion.metadata,
    };

    // Get all pending proposals
    const proposals = await ctx.db
      .query('proposals')
      .withIndex('by_recipe_status', (q: any) =>
        q.eq('recipeId', args.recipeId),
      )
      .filter((q: any) => q.eq(q.field('status'), 'pending'))
      .order('asc')
      .collect();

    // Merge proposals
    const { state: proposedState, diffMetadata } = mergeProposedState(
      currentState,
      proposals.map((p) => ({
        _id: p._id,
        createdAt: p.createdAt,
        operations: p.operations,
        rejectedOperations: p.rejectedOperations,
        appliedOperations: p.appliedOperations,
      })),
    );

    // Convert Maps to arrays for return
    return {
      currentState,
      proposedState,
      diffMetadata: {
        ingredients: Array.from(diffMetadata.ingredients.entries()).map(
          ([itemId, meta]) => ({
            itemId,
            ...meta,
          }),
        ),
        steps: Array.from(diffMetadata.steps.entries()).map(
          ([itemId, meta]) => ({
            itemId,
            ...meta,
          }),
        ),
        notes: Array.from(diffMetadata.notes.entries()).map(
          ([itemId, meta]) => ({
            itemId,
            ...meta,
          }),
        ),
        metadata: Array.from(diffMetadata.metadata.entries()).map(
          ([field, meta]) => ({
            field,
            ...meta,
          }),
        ),
      },
    };
  },
});

/**
 * Reject an individual operation within a proposal
 */
export const rejectProposalOperation = mutation({
  args: {
    proposalId: v.id('proposals'),
    operationIndex: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) {
      throw new Error('Proposal not found');
    }

    if (proposal.status !== 'pending') {
      throw new Error(
        `Cannot reject operation in proposal with status: ${proposal.status}`,
      );
    }

    // Check edit permission
    await checkEditPermission(ctx, proposal.recipeId, userId);

    // Validate operation index
    if (
      args.operationIndex < 0 ||
      args.operationIndex >= proposal.operations.length
    ) {
      throw new Error('Invalid operation index');
    }

    // Add to rejected operations array
    const rejectedOps = new Set(proposal.rejectedOperations || []);
    rejectedOps.add(args.operationIndex);

    await ctx.db.patch(args.proposalId, {
      rejectedOperations: Array.from(rejectedOps).sort((a, b) => a - b),
    });

    return null;
  },
});

/**
 * Apply specific operations from a proposal (partial application)
 */
export const applyProposalOperations = mutation({
  args: {
    proposalId: v.id('proposals'),
    operationIndices: v.optional(v.array(v.number())), // If not provided, apply all non-rejected
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const now = Date.now();

    // Load proposal
    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) {
      throw new Error('Proposal not found');
    }

    if (proposal.status !== 'pending') {
      throw new Error(
        `Cannot apply operations from proposal with status: ${proposal.status}`,
      );
    }

    // Check edit permission
    await checkEditPermission(ctx, proposal.recipeId, userId);

    // Load current recipe and version
    const recipe = await ctx.db.get(proposal.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (!recipe.currentVersionId) {
      throw new Error('Recipe has no current version');
    }

    const currentVersion = await ctx.db.get(recipe.currentVersionId);
    if (!currentVersion) {
      throw new Error('Current version not found');
    }

    // Determine which operations to apply (exclude already applied and rejected)
    const appliedOps = new Set(proposal.appliedOperations || []);
    const rejectedOps = new Set(proposal.rejectedOperations || []);
    const operationsToApply = args.operationIndices
      ? args.operationIndices.filter(
          (idx) => !appliedOps.has(idx) && !rejectedOps.has(idx),
        )
      : proposal.operations
          .map((_, idx) => idx)
          .filter((idx) => !appliedOps.has(idx) && !rejectedOps.has(idx));

    if (operationsToApply.length === 0) {
      throw new Error('No operations to apply');
    }

    // Validate indices
    for (const idx of operationsToApply) {
      if (idx < 0 || idx >= proposal.operations.length) {
        throw new Error(`Invalid operation index: ${idx}`);
      }
    }

    // Apply operations sequentially
    let newState: {
      ingredients: Array<{
        id: string;
        name: string;
        amount?: string;
        unit?: string;
        order: number;
      }>;
      steps: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      notes?: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      metadata?: {
        servings?: number;
        prepTime?: number;
        cookTime?: number;
      };
    } = {
      ingredients: currentVersion.ingredients,
      steps: currentVersion.steps,
      notes: currentVersion.notes,
      metadata: currentVersion.metadata,
    };

    // Sort indices to apply in order
    const sortedIndices = [...operationsToApply].sort((a, b) => a - b);

    for (const opIndex of sortedIndices) {
      const operation = proposal.operations[opIndex];
      try {
        newState = applyOperation(operation, newState);
      } catch (error) {
        throw new Error(
          `Failed to apply operation ${opIndex}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    // Create new version
    const nextVersionNumber = await getNextVersionNumber(
      ctx,
      proposal.recipeId,
    );
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId: proposal.recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: currentVersion._id,
      changeType: 'edit',
      changeDescription: `${proposal.description} (partial)`,
      proposalId: args.proposalId,
      ingredients: newState.ingredients,
      steps: newState.steps,
      notes: newState.notes,
      metadata: newState.metadata,
    });

    // Update recipe
    await ctx.db.patch(proposal.recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    // Track applied operations
    for (const idx of operationsToApply) {
      appliedOps.add(idx);
    }

    await ctx.db.patch(args.proposalId, {
      appliedOperations: Array.from(appliedOps).sort((a, b) => a - b),
    });

    // Check if all operations are now applied or rejected
    const remainingOps = proposal.operations
      .map((_, idx) => idx)
      .filter((idx) => !appliedOps.has(idx) && !rejectedOps.has(idx));

    if (remainingOps.length === 0) {
      // All operations applied or rejected, mark proposal as applied
      await ctx.db.patch(args.proposalId, {
        status: 'applied',
        appliedAt: now,
        appliedBy: userId,
        appliedVersionId: versionId,
      });
    }

    return { versionId };
  },
});

/**
 * Apply a proposal (creates new version)
 */
export const applyProposal = mutation({
  args: {
    proposalId: v.id('proposals'),
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const now = Date.now();

    // Load proposal
    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) {
      throw new Error('Proposal not found');
    }

    if (proposal.status !== 'pending') {
      throw new Error(`Cannot apply proposal with status: ${proposal.status}`);
    }

    // Check edit permission
    await checkEditPermission(ctx, proposal.recipeId, userId);

    // Get operations that haven't been applied yet
    const appliedOps = new Set(proposal.appliedOperations || []);
    const rejectedOps = new Set(proposal.rejectedOperations || []);
    const operationsToApply = proposal.operations
      .map((_, idx) => idx)
      .filter((idx) => !appliedOps.has(idx) && !rejectedOps.has(idx));

    if (operationsToApply.length === 0) {
      throw new Error(
        'No operations to apply (all operations already applied or rejected)',
      );
    }

    // Load current recipe and version
    const recipe = await ctx.db.get(proposal.recipeId);
    if (!recipe) {
      throw new Error('Recipe not found');
    }

    if (!recipe.currentVersionId) {
      throw new Error('Recipe has no current version');
    }

    const currentVersion = await ctx.db.get(recipe.currentVersionId);
    if (!currentVersion) {
      throw new Error('Current version not found');
    }

    // Apply only remaining operations sequentially
    let newState: {
      ingredients: Array<{
        id: string;
        name: string;
        amount?: string;
        unit?: string;
        order: number;
      }>;
      steps: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      notes?: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      metadata?: {
        servings?: number;
        prepTime?: number;
        cookTime?: number;
      };
    } = {
      ingredients: currentVersion.ingredients,
      steps: currentVersion.steps,
      notes: currentVersion.notes,
      metadata: currentVersion.metadata,
    };

    // Sort indices to apply in order
    const sortedIndices = [...operationsToApply].sort((a, b) => a - b);

    for (const opIndex of sortedIndices) {
      const operation = proposal.operations[opIndex];
      try {
        newState = applyOperation(operation, newState);
      } catch (error) {
        // Mark proposal as conflicted
        await ctx.db.patch(args.proposalId, {
          status: 'conflicted',
        });
        throw new Error(
          `Failed to apply operation ${opIndex}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    // Create new version
    const nextVersionNumber = await getNextVersionNumber(
      ctx,
      proposal.recipeId,
    );
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId: proposal.recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: currentVersion._id,
      changeType: 'edit',
      changeDescription: proposal.description,
      proposalId: args.proposalId,
      ingredients: newState.ingredients,
      steps: newState.steps,
      notes: newState.notes,
      metadata: newState.metadata,
    });

    // Update recipe
    await ctx.db.patch(proposal.recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    // Update proposal - mark all operations as applied
    const allAppliedOps = new Set(appliedOps);
    for (const idx of operationsToApply) {
      allAppliedOps.add(idx);
    }

    await ctx.db.patch(args.proposalId, {
      status: 'applied',
      appliedAt: now,
      appliedBy: userId,
      appliedVersionId: versionId,
      appliedOperations: Array.from(allAppliedOps).sort((a, b) => a - b),
    });

    return { versionId };
  },
});

/**
 * Reject a proposal
 */
export const rejectProposal = mutation({
  args: {
    proposalId: v.id('proposals'),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);

    const proposal = await ctx.db.get(args.proposalId);
    if (!proposal) {
      throw new Error('Proposal not found');
    }

    if (proposal.status !== 'pending') {
      throw new Error(`Cannot reject proposal with status: ${proposal.status}`);
    }

    // Check edit permission
    await checkEditPermission(ctx, proposal.recipeId, userId);

    // Update proposal status
    await ctx.db.patch(args.proposalId, {
      status: 'rejected',
    });

    return null;
  },
});

/**
 * Batch apply multiple proposals atomically
 */
export const batchApplyProposals = mutation({
  args: {
    proposalIds: v.array(v.id('proposals')),
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const now = Date.now();

    if (args.proposalIds.length === 0) {
      throw new Error('Must provide at least one proposal');
    }

    // Load all proposals and validate
    const proposals = await Promise.all(
      args.proposalIds.map((id) => ctx.db.get(id)),
    );

    for (const proposal of proposals) {
      if (!proposal) {
        throw new Error('Proposal not found');
      }
      if (proposal.status !== 'pending') {
        throw new Error(
          `Cannot apply proposal with status: ${proposal.status}`,
        );
      }
    }

    // All proposals must be for the same recipe
    const recipeId = proposals[0]!.recipeId;
    for (const proposal of proposals) {
      if (proposal!.recipeId !== recipeId) {
        throw new Error('All proposals must be for the same recipe');
      }
    }

    // Check edit permission
    await checkEditPermission(ctx, recipeId, userId);

    // Load current version
    const recipe = await ctx.db.get(recipeId);
    if (!recipe || !recipe.currentVersionId) {
      throw new Error('Recipe or current version not found');
    }

    const currentVersion = await ctx.db.get(recipe.currentVersionId);
    if (!currentVersion) {
      throw new Error('Current version not found');
    }

    // Apply all operations sequentially
    let newState: {
      ingredients: Array<{
        id: string;
        name: string;
        amount?: string;
        unit?: string;
        order: number;
      }>;
      steps: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      notes?: Array<{
        id: string;
        content: string;
        order: number;
      }>;
      metadata?: {
        servings?: number;
        prepTime?: number;
        cookTime?: number;
      };
    } = {
      ingredients: currentVersion.ingredients,
      steps: currentVersion.steps,
      notes: currentVersion.notes,
      metadata: currentVersion.metadata,
    };

    for (const proposal of proposals) {
      for (const operation of proposal!.operations) {
        try {
          newState = applyOperation(operation, newState);
        } catch (error) {
          throw new Error(
            `Failed to apply operation from proposal ${proposal!._id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }

    // Create single new version representing all changes
    const nextVersionNumber = await getNextVersionNumber(ctx, recipeId);
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: currentVersion._id,
      changeType: 'edit',
      changeDescription: `Batch applied ${proposals.length} proposals`,
      ingredients: newState.ingredients,
      steps: newState.steps,
      notes: newState.notes,
      metadata: newState.metadata,
    });

    // Update recipe
    await ctx.db.patch(recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    // Update all proposals
    for (const proposal of proposals) {
      await ctx.db.patch(proposal!._id, {
        status: 'applied',
        appliedAt: now,
        appliedBy: userId,
        appliedVersionId: versionId,
      });
    }

    return { versionId };
  },
});

/**
 * Rollback to a previous version
 */
export const rollbackVersion = mutation({
  args: {
    recipeId: v.id('recipes'),
    targetVersionId: v.id('recipeVersions'),
  },
  returns: v.object({
    versionId: v.id('recipeVersions'),
  }),
  handler: async (ctx, args) => {
    const userId = await getAuthenticatedUserId(ctx);
    const now = Date.now();

    await checkEditPermission(ctx, args.recipeId, userId);

    // Verify target version belongs to recipe
    const targetVersion = await ctx.db.get(args.targetVersionId);
    if (!targetVersion || targetVersion.recipeId !== args.recipeId) {
      throw new Error('Target version not found or does not belong to recipe');
    }

    // Get current version
    const recipe = await ctx.db.get(args.recipeId);
    if (!recipe || !recipe.currentVersionId) {
      throw new Error('Recipe or current version not found');
    }

    // Create new version that copies target version's content
    const nextVersionNumber = await getNextVersionNumber(ctx, args.recipeId);
    const versionId = await ctx.db.insert('recipeVersions', {
      recipeId: args.recipeId,
      versionNumber: nextVersionNumber,
      createdBy: userId,
      createdAt: now,
      parentVersionId: recipe.currentVersionId,
      changeType: 'rollback',
      changeDescription: `Rolled back to version ${targetVersion.versionNumber}`,
      ingredients: targetVersion.ingredients,
      steps: targetVersion.steps,
      notes: targetVersion.notes,
      metadata: targetVersion.metadata,
    });

    // Update recipe
    await ctx.db.patch(args.recipeId, {
      currentVersionId: versionId,
      updatedAt: now,
    });

    return { versionId };
  },
});
