'use client';

import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { OperationControls } from './operation-controls';
import type { Id } from '@convex/_generated/dataModel';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { cn } from '~/lib/utils';

interface RecipeAboutTabProps {
  recipe: NonNullable<
    ReturnType<typeof useQuery<typeof api.recipes.getRecipe>>
  >;
  currentVersion: ReturnType<
    typeof useQuery<typeof api.recipes.getCurrentVersion>
  >;
}

export function RecipeAboutTab({
  recipe,
  currentVersion,
}: RecipeAboutTabProps) {
  const recipeId = recipe._id;
  const proposedState = useQuery(api.proposals.getProposedRecipeState, {
    recipeId,
  });

  // Merge metadata from both recipe and currentVersion to check for content
  const metadata = {
    ...recipe.metadata,
    ...currentVersion?.metadata,
  };

  // Get metadata diff if proposals exist
  const metadataDiffMap = proposedState
    ? new Map(
        proposedState.diffMetadata.metadata.map(
          (d: {
            field: string;
            type: string;
            proposalId: Id<'proposals'>;
            operationIndex: number;
          }) => [d.field, d],
        ),
      )
    : new Map();

  // Get proposal counts for ingredients and instructions
  const pendingProposals = useQuery(api.proposals.listProposals, {
    recipeId,
    status: 'pending',
  });

  const ingredientProposalCount =
    pendingProposals?.filter((p) =>
      p.operations.some((op) => op.target === 'ingredient'),
    ).length ?? 0;

  const instructionProposalCount =
    pendingProposals?.filter((p) =>
      p.operations.some((op) => op.target === 'step'),
    ).length ?? 0;

  const hasMetadataProposals = metadataDiffMap.size > 0;
  const hasContent =
    recipe.description ||
    metadata.tags?.length ||
    metadata.cuisine ||
    metadata.difficulty ||
    metadata.servings ||
    metadata.prepTime ||
    metadata.cookTime ||
    hasMetadataProposals ||
    ingredientProposalCount > 0 ||
    instructionProposalCount > 0;

  if (!hasContent) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">
            Create your recipe with Recipe Assistant to get started.
          </p>
        </CardContent>
      </Card>
    );
  }

  const currentMetadata = proposedState?.currentState.metadata;
  const proposedMetadata = proposedState?.proposedState.metadata;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent>
          <div className="space-y-6">
            {recipe.description && (
              <div>
                <h3 className="text-lg font-semibold mb-2">Description</h3>
                <p className="text-muted-foreground">{recipe.description}</p>
              </div>
            )}
            {(currentVersion || hasMetadataProposals) && (
              <div>
                <h3 className="text-lg font-semibold mb-4">Details</h3>
                <div className="grid grid-cols-2 gap-4">
                  {(['servings', 'prepTime', 'cookTime'] as const).map(
                    (field) => {
                      const currentValue =
                        currentMetadata?.[field] ??
                        currentVersion?.metadata?.[field];
                      const proposedValue = proposedMetadata?.[field];
                      const diff = metadataDiffMap.get(field);
                      const isDeleted = diff?.type === 'delete';
                      const isAdded = diff?.type === 'add';
                      const isModified = diff?.type === 'modify';

                      if (currentValue == null && proposedValue == null) {
                        return null;
                      }

                      const displayValue = proposedValue ?? currentValue;
                      const label =
                        field === 'prepTime'
                          ? 'Prep Time'
                          : field === 'cookTime'
                            ? 'Cook Time'
                            : 'Servings';

                      return (
                        <div
                          key={field}
                          className={cn(
                            'group relative rounded-md p-2 -mx-2 transition-colors',
                            isDeleted &&
                              'bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500',
                            isAdded &&
                              'bg-green-50 dark:bg-green-950/30 border-l-4 border-green-500',
                            isModified &&
                              'bg-yellow-50 dark:bg-yellow-950/30 border-l-4 border-yellow-500',
                          )}
                        >
                          <span className="text-sm text-muted-foreground">
                            {label}:
                          </span>{' '}
                          {isDeleted && currentValue != null && (
                            <span className="text-muted-foreground line-through">
                              {field === 'prepTime' || field === 'cookTime'
                                ? `${currentValue} min`
                                : currentValue}
                            </span>
                          )}
                          {isModified && currentValue != null && (
                            <span className="text-muted-foreground line-through text-sm">
                              {field === 'prepTime' || field === 'cookTime'
                                ? `${currentValue} min`
                                : currentValue}
                            </span>
                          )}
                          {!isDeleted && displayValue != null && (
                            <span
                              className={cn(
                                'font-medium',
                                isAdded && 'text-green-700 dark:text-green-300',
                                isModified &&
                                  'text-yellow-700 dark:text-yellow-300',
                              )}
                            >
                              {field === 'prepTime' || field === 'cookTime'
                                ? `${displayValue} min`
                                : displayValue}
                            </span>
                          )}
                          {diff && (
                            <div className="absolute top-2 right-2">
                              <OperationControls
                                proposalId={diff.proposalId}
                                operationIndex={diff.operationIndex}
                              />
                            </div>
                          )}
                        </div>
                      );
                    },
                  )}
                </div>
              </div>
            )}
            {recipe.metadata && (
              <div>
                <h3 className="text-lg font-semibold mb-2">Tags & Info</h3>
                <div className="flex flex-wrap gap-2">
                  {recipe.metadata.tags?.map((tag) => (
                    <Badge key={tag} variant="secondary">
                      {tag}
                    </Badge>
                  ))}
                  {recipe.metadata.cuisine && (
                    <Badge variant="outline">
                      Cuisine: {recipe.metadata.cuisine}
                    </Badge>
                  )}
                  {recipe.metadata.difficulty && (
                    <Badge variant="outline">
                      Difficulty: {recipe.metadata.difficulty}
                    </Badge>
                  )}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Pending Proposals Summary */}
      {(ingredientProposalCount > 0 || instructionProposalCount > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Pending Proposals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {ingredientProposalCount > 0 && (
                <div className="flex items-center justify-between p-3 rounded-md bg-muted/50">
                  <div>
                    <p className="font-medium">Ingredients</p>
                    <p className="text-sm text-muted-foreground">
                      {ingredientProposalCount}{' '}
                      {ingredientProposalCount === 1 ? 'proposal' : 'proposals'}{' '}
                      pending
                    </p>
                  </div>
                  <Badge variant="secondary">{ingredientProposalCount}</Badge>
                </div>
              )}
              {instructionProposalCount > 0 && (
                <div className="flex items-center justify-between p-3 rounded-md bg-muted/50">
                  <div>
                    <p className="font-medium">Instructions</p>
                    <p className="text-sm text-muted-foreground">
                      {instructionProposalCount}{' '}
                      {instructionProposalCount === 1
                        ? 'proposal'
                        : 'proposals'}{' '}
                      pending
                    </p>
                  </div>
                  <Badge variant="secondary">{instructionProposalCount}</Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
