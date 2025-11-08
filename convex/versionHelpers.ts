import { v } from 'convex/values';
import { query } from './_generated/server';

/**
 * Compute diff between two recipe versions
 */
export type RecipeVersionDiff = {
  ingredients: {
    added: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    modified: Array<{
      id: string;
      before: { name: string; amount?: string; unit?: string; order: number };
      after: { name: string; amount?: string; unit?: string; order: number };
    }>;
    deleted: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    reordered: Array<{ id: string; before: number; after: number }>;
  };
  steps: {
    added: Array<{ id: string; content: string; order: number }>;
    modified: Array<{
      id: string;
      before: { content: string; order: number };
      after: { content: string; order: number };
    }>;
    deleted: Array<{ id: string; content: string; order: number }>;
    reordered: Array<{ id: string; before: number; after: number }>;
  };
  notes: {
    added: Array<{ id: string; content: string; order: number }>;
    modified: Array<{
      id: string;
      before: { content: string; order: number };
      after: { content: string; order: number };
    }>;
    deleted: Array<{ id: string; content: string; order: number }>;
    reordered: Array<{ id: string; before: number; after: number }>;
  };
  metadata?: {
    changed: boolean;
    before?: { servings?: number; prepTime?: number; cookTime?: number };
    after?: { servings?: number; prepTime?: number; cookTime?: number };
  };
};

/**
 * Compute diff between two versions
 */
export function computeVersionDiff(
  fromVersion: {
    ingredients: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    steps: Array<{ id: string; content: string; order: number }>;
    notes?: Array<{ id: string; content: string; order: number }>;
    metadata?: { servings?: number; prepTime?: number; cookTime?: number };
  },
  toVersion: {
    ingredients: Array<{
      id: string;
      name: string;
      amount?: string;
      unit?: string;
      order: number;
    }>;
    steps: Array<{ id: string; content: string; order: number }>;
    notes?: Array<{ id: string; content: string; order: number }>;
    metadata?: { servings?: number; prepTime?: number; cookTime?: number };
  },
): RecipeVersionDiff {
  const diff: RecipeVersionDiff = {
    ingredients: { added: [], modified: [], deleted: [], reordered: [] },
    steps: { added: [], modified: [], deleted: [], reordered: [] },
    notes: { added: [], modified: [], deleted: [], reordered: [] },
  };

  // Diff ingredients
  const fromIngredientsMap = new Map(
    fromVersion.ingredients.map((i) => [i.id, i]),
  );
  const toIngredientsMap = new Map(toVersion.ingredients.map((i) => [i.id, i]));

  // Find added and modified
  for (const toIng of toVersion.ingredients) {
    const fromIng = fromIngredientsMap.get(toIng.id);
    if (!fromIng) {
      diff.ingredients.added.push(toIng);
    } else {
      // Check if modified
      if (
        fromIng.name !== toIng.name ||
        fromIng.amount !== toIng.amount ||
        fromIng.unit !== toIng.unit
      ) {
        diff.ingredients.modified.push({
          id: toIng.id,
          before: {
            name: fromIng.name,
            amount: fromIng.amount,
            unit: fromIng.unit,
            order: fromIng.order,
          },
          after: {
            name: toIng.name,
            amount: toIng.amount,
            unit: toIng.unit,
            order: toIng.order,
          },
        });
      }
      // Check if reordered
      if (fromIng.order !== toIng.order) {
        diff.ingredients.reordered.push({
          id: toIng.id,
          before: fromIng.order,
          after: toIng.order,
        });
      }
    }
  }

  // Find deleted
  for (const fromIng of fromVersion.ingredients) {
    if (!toIngredientsMap.has(fromIng.id)) {
      diff.ingredients.deleted.push(fromIng);
    }
  }

  // Diff steps
  const fromStepsMap = new Map(fromVersion.steps.map((s) => [s.id, s]));
  const toStepsMap = new Map(toVersion.steps.map((s) => [s.id, s]));

  // Find added and modified
  for (const toStep of toVersion.steps) {
    const fromStep = fromStepsMap.get(toStep.id);
    if (!fromStep) {
      diff.steps.added.push(toStep);
    } else {
      // Check if modified
      if (fromStep.content !== toStep.content) {
        diff.steps.modified.push({
          id: toStep.id,
          before: { content: fromStep.content, order: fromStep.order },
          after: { content: toStep.content, order: toStep.order },
        });
      }
      // Check if reordered
      if (fromStep.order !== toStep.order) {
        diff.steps.reordered.push({
          id: toStep.id,
          before: fromStep.order,
          after: toStep.order,
        });
      }
    }
  }

  // Find deleted
  for (const fromStep of fromVersion.steps) {
    if (!toStepsMap.has(fromStep.id)) {
      diff.steps.deleted.push(fromStep);
    }
  }

  // Diff notes
  const fromNotes = fromVersion.notes || [];
  const toNotes = toVersion.notes || [];
  const fromNotesMap = new Map(fromNotes.map((n) => [n.id, n]));
  const toNotesMap = new Map(toNotes.map((n) => [n.id, n]));

  // Find added and modified
  for (const toNote of toNotes) {
    const fromNote = fromNotesMap.get(toNote.id);
    if (!fromNote) {
      diff.notes.added.push(toNote);
    } else {
      // Check if modified
      if (fromNote.content !== toNote.content) {
        diff.notes.modified.push({
          id: toNote.id,
          before: { content: fromNote.content, order: fromNote.order },
          after: { content: toNote.content, order: toNote.order },
        });
      }
      // Check if reordered
      if (fromNote.order !== toNote.order) {
        diff.notes.reordered.push({
          id: toNote.id,
          before: fromNote.order,
          after: toNote.order,
        });
      }
    }
  }

  // Find deleted
  for (const fromNote of fromNotes) {
    if (!toNotesMap.has(fromNote.id)) {
      diff.notes.deleted.push(fromNote);
    }
  }

  // Diff metadata
  if (
    JSON.stringify(fromVersion.metadata) !== JSON.stringify(toVersion.metadata)
  ) {
    diff.metadata = {
      changed: true,
      before: fromVersion.metadata,
      after: toVersion.metadata,
    };
  }

  return diff;
}

/**
 * Get diff between two versions (query)
 */
export const getVersionDiff = query({
  args: {
    fromVersionId: v.id('recipeVersions'),
    toVersionId: v.id('recipeVersions'),
  },
  returns: v.object({
    ingredients: v.object({
      added: v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          amount: v.optional(v.string()),
          unit: v.optional(v.string()),
          order: v.number(),
        }),
      ),
      modified: v.array(
        v.object({
          id: v.string(),
          before: v.object({
            name: v.string(),
            amount: v.optional(v.string()),
            unit: v.optional(v.string()),
            order: v.number(),
          }),
          after: v.object({
            name: v.string(),
            amount: v.optional(v.string()),
            unit: v.optional(v.string()),
            order: v.number(),
          }),
        }),
      ),
      deleted: v.array(
        v.object({
          id: v.string(),
          name: v.string(),
          amount: v.optional(v.string()),
          unit: v.optional(v.string()),
          order: v.number(),
        }),
      ),
      reordered: v.array(
        v.object({
          id: v.string(),
          before: v.number(),
          after: v.number(),
        }),
      ),
    }),
    steps: v.object({
      added: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      modified: v.array(
        v.object({
          id: v.string(),
          before: v.object({
            content: v.string(),
            order: v.number(),
          }),
          after: v.object({
            content: v.string(),
            order: v.number(),
          }),
        }),
      ),
      deleted: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      reordered: v.array(
        v.object({
          id: v.string(),
          before: v.number(),
          after: v.number(),
        }),
      ),
    }),
    notes: v.object({
      added: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      modified: v.array(
        v.object({
          id: v.string(),
          before: v.object({
            content: v.string(),
            order: v.number(),
          }),
          after: v.object({
            content: v.string(),
            order: v.number(),
          }),
        }),
      ),
      deleted: v.array(
        v.object({
          id: v.string(),
          content: v.string(),
          order: v.number(),
        }),
      ),
      reordered: v.array(
        v.object({
          id: v.string(),
          before: v.number(),
          after: v.number(),
        }),
      ),
    }),
    metadata: v.optional(
      v.object({
        changed: v.boolean(),
        before: v.optional(
          v.object({
            servings: v.optional(v.number()),
            prepTime: v.optional(v.number()),
            cookTime: v.optional(v.number()),
          }),
        ),
        after: v.optional(
          v.object({
            servings: v.optional(v.number()),
            prepTime: v.optional(v.number()),
            cookTime: v.optional(v.number()),
          }),
        ),
      }),
    ),
  }),
  handler: async (ctx, args) => {
    const fromVersion = await ctx.db.get(args.fromVersionId);
    const toVersion = await ctx.db.get(args.toVersionId);

    if (!fromVersion || !toVersion) {
      throw new Error('One or both versions not found');
    }

    if (fromVersion.recipeId !== toVersion.recipeId) {
      throw new Error('Versions must belong to the same recipe');
    }

    return computeVersionDiff(fromVersion, toVersion);
  },
});

/**
 * Detect conflicts between a proposal and current version
 * Returns true if there are conflicts that require manual resolution
 */
export function detectConflicts(
  proposal: {
    operations: Array<{
      type: 'add' | 'modify' | 'delete' | 'reorder';
      target: 'ingredient' | 'step' | 'metadata' | 'note';
      targetId?: string;
    }>;
  },
  currentVersion: {
    ingredients: Array<{ id: string }>;
    steps: Array<{ id: string }>;
    notes?: Array<{ id: string }>;
  },
  expectedParentVersion: {
    ingredients: Array<{ id: string }>;
    steps: Array<{ id: string }>;
    notes?: Array<{ id: string }>;
  },
): { hasConflicts: boolean; conflicts: Array<string> } {
  const conflicts: Array<string> = [];

  // Check if operations target items that have changed
  for (const operation of proposal.operations) {
    if (operation.type === 'modify' || operation.type === 'delete') {
      if (operation.target === 'ingredient' && operation.targetId) {
        const existsInCurrent = currentVersion.ingredients.some(
          (i) => i.id === operation.targetId,
        );
        const existsInExpected = expectedParentVersion.ingredients.some(
          (i) => i.id === operation.targetId,
        );

        if (!existsInCurrent && existsInExpected) {
          conflicts.push(
            `Ingredient ${operation.targetId} was deleted in current version`,
          );
        }
      } else if (operation.target === 'step' && operation.targetId) {
        const existsInCurrent = currentVersion.steps.some(
          (s) => s.id === operation.targetId,
        );
        const existsInExpected = expectedParentVersion.steps.some(
          (s) => s.id === operation.targetId,
        );

        if (!existsInCurrent && existsInExpected) {
          conflicts.push(
            `Step ${operation.targetId} was deleted in current version`,
          );
        }
      } else if (operation.target === 'note' && operation.targetId) {
        const existsInCurrent = (currentVersion.notes || []).some(
          (n) => n.id === operation.targetId,
        );
        const existsInExpected = (expectedParentVersion.notes || []).some(
          (n) => n.id === operation.targetId,
        );

        if (!existsInCurrent && existsInExpected) {
          conflicts.push(
            `Note ${operation.targetId} was deleted in current version`,
          );
        }
      }
    }
  }

  return {
    hasConflicts: conflicts.length > 0,
    conflicts,
  };
}

/**
 * Generate human-readable diff summary
 */
export function generateDiffSummary(diff: RecipeVersionDiff): string {
  const parts: Array<string> = [];

  if (diff.ingredients.added.length > 0) {
    parts.push(`Added ${diff.ingredients.added.length} ingredient(s)`);
  }
  if (diff.ingredients.modified.length > 0) {
    parts.push(`Modified ${diff.ingredients.modified.length} ingredient(s)`);
  }
  if (diff.ingredients.deleted.length > 0) {
    parts.push(`Deleted ${diff.ingredients.deleted.length} ingredient(s)`);
  }
  if (diff.ingredients.reordered.length > 0) {
    parts.push(`Reordered ${diff.ingredients.reordered.length} ingredient(s)`);
  }

  if (diff.steps.added.length > 0) {
    parts.push(`Added ${diff.steps.added.length} step(s)`);
  }
  if (diff.steps.modified.length > 0) {
    parts.push(`Modified ${diff.steps.modified.length} step(s)`);
  }
  if (diff.steps.deleted.length > 0) {
    parts.push(`Deleted ${diff.steps.deleted.length} step(s)`);
  }
  if (diff.steps.reordered.length > 0) {
    parts.push(`Reordered ${diff.steps.reordered.length} step(s)`);
  }

  if (diff.notes.added.length > 0) {
    parts.push(`Added ${diff.notes.added.length} note(s)`);
  }
  if (diff.notes.modified.length > 0) {
    parts.push(`Modified ${diff.notes.modified.length} note(s)`);
  }
  if (diff.notes.deleted.length > 0) {
    parts.push(`Deleted ${diff.notes.deleted.length} note(s)`);
  }
  if (diff.notes.reordered.length > 0) {
    parts.push(`Reordered ${diff.notes.reordered.length} note(s)`);
  }

  if (diff.metadata?.changed) {
    parts.push('Updated metadata');
  }

  return parts.length > 0 ? parts.join(', ') : 'No changes';
}
