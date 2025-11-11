'use client';

import { useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { EditIcon } from 'lucide-react';
import { OperationControls } from './operation-controls';
import { RecipeIngredientsEditor } from './recipe-ingredients-editor';
import { RecipeStepsEditor } from './recipe-steps-editor';
import { RecipeNotesEditor } from './recipe-notes-editor';
import type { Id } from '@convex/_generated/dataModel';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';

interface RecipeDiffViewProps {
  recipeId: Id<'recipes'>;
  section?: 'ingredients' | 'steps' | 'metadata' | 'notes' | 'all';
  activeTab?: string;
}

export function RecipeDiffView({
  recipeId,
  section = 'all',
  activeTab,
}: RecipeDiffViewProps) {
  const [isEditingIngredients, setIsEditingIngredients] = useState(false);
  const [isEditingSteps, setIsEditingSteps] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);

  const proposedState = useQuery(api.proposals.getProposedRecipeState, {
    recipeId,
  });
  const recipe = useQuery(api.recipes.getRecipe, { recipeId });
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  if (proposedState === undefined) {
    return (
      <div className="space-y-6">
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">Loading recipe...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { currentState, proposedState: proposed, diffMetadata } = proposedState;

  // Create maps for quick lookup
  const ingredientDiffMap = new Map(
    diffMetadata.ingredients.map((d) => [d.itemId, d]),
  );
  const stepDiffMap = new Map(diffMetadata.steps.map((d) => [d.itemId, d]));
  const noteDiffMap = new Map(diffMetadata.notes.map((d) => [d.itemId, d]));
  const metadataDiffMap = new Map(
    diffMetadata.metadata.map((d) => [d.field, d]),
  );

  // Merge ingredients: show deleted from current, added/modified from proposed
  const allIngredientIds = new Set<string>();
  currentState.ingredients.forEach((ing) => allIngredientIds.add(ing.id));
  proposed.ingredients.forEach((ing) => allIngredientIds.add(ing.id));

  const mergedIngredients = Array.from(allIngredientIds)
    .map((id) => {
      const current = currentState.ingredients.find((ing) => ing.id === id);
      const proposedIng = proposed.ingredients.find((ing) => ing.id === id);
      const diff = ingredientDiffMap.get(id);

      if (diff?.type === 'delete') {
        return { ...current!, diff, proposed: null };
      }
      if (diff?.type === 'add') {
        return { current: null, diff, proposed: proposedIng! };
      }
      if (diff?.type === 'modify') {
        return { current, diff, proposed: proposedIng! };
      }
      // No change
      return { current, diff: null, proposed: proposedIng || current };
    })
    .filter((item) => item.current || item.proposed)
    .sort((a, b) => {
      const orderA = a.proposed?.order ?? a.current?.order ?? 0;
      const orderB = b.proposed?.order ?? b.current?.order ?? 0;
      return orderA - orderB;
    });

  // Merge steps similarly
  const allStepIds = new Set<string>();
  currentState.steps.forEach((step) => allStepIds.add(step.id));
  proposed.steps.forEach((step) => allStepIds.add(step.id));

  const mergedSteps = Array.from(allStepIds)
    .map((id) => {
      const current = currentState.steps.find((step) => step.id === id);
      const proposedStep = proposed.steps.find((step) => step.id === id);
      const diff = stepDiffMap.get(id);

      if (diff?.type === 'delete') {
        return { ...current!, diff, proposed: null };
      }
      if (diff?.type === 'add') {
        return { current: null, diff, proposed: proposedStep! };
      }
      if (diff?.type === 'modify') {
        return { current, diff, proposed: proposedStep! };
      }
      return { current, diff: null, proposed: proposedStep || current };
    })
    .filter((item) => item.current || item.proposed)
    .sort((a, b) => {
      const orderA = a.proposed?.order ?? a.current?.order ?? 0;
      const orderB = b.proposed?.order ?? b.current?.order ?? 0;
      return orderA - orderB;
    });

  // Merge notes similarly
  const allNoteIds = new Set<string>();
  (currentState.notes || []).forEach((note) => allNoteIds.add(note.id));
  (proposed.notes || []).forEach((note) => allNoteIds.add(note.id));

  const mergedNotes = Array.from(allNoteIds)
    .map((id) => {
      const current = (currentState.notes || []).find((note) => note.id === id);
      const proposedNote = (proposed.notes || []).find(
        (note) => note.id === id,
      );
      const diff = noteDiffMap.get(id);

      if (diff?.type === 'delete') {
        return { ...current!, diff, proposed: null };
      }
      if (diff?.type === 'add') {
        return { current: null, diff, proposed: proposedNote! };
      }
      if (diff?.type === 'modify') {
        return { current, diff, proposed: proposedNote! };
      }
      return { current, diff: null, proposed: proposedNote || current };
    })
    .filter((item) => item.current || item.proposed)
    .sort((a, b) => {
      const orderA = a.proposed?.order ?? a.current?.order ?? 0;
      const orderB = b.proposed?.order ?? b.current?.order ?? 0;
      return orderA - orderB;
    });

  const hasPendingChanges =
    diffMetadata.ingredients.length > 0 ||
    diffMetadata.steps.length > 0 ||
    diffMetadata.notes.length > 0 ||
    diffMetadata.metadata.length > 0;

  const showIngredients = section === 'all' || section === 'ingredients';
  const showSteps = section === 'all' || section === 'steps';
  const showMetadata = section === 'all' || section === 'metadata';
  const showNotes = section === 'all' || section === 'notes';

  return (
    <div className="space-y-6">
      {/* Ingredients */}
      {showIngredients && (
        <>
          {isEditingIngredients && currentVersion ? (
            <Card>
              <CardContent>
                <RecipeIngredientsEditor
                  recipeId={recipeId}
                  currentVersionId={recipe?.currentVersionId}
                  ingredients={currentVersion.ingredients}
                  onSave={() => setIsEditingIngredients(false)}
                />
              </CardContent>
            </Card>
          ) : mergedIngredients.length > 0 || hasPendingChanges ? (
            <Card>
              {activeTab !== 'ingredients' && (
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Ingredients</CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingIngredients(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
              )}
              {activeTab === 'ingredients' && (
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Ingredients</CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingIngredients(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
              )}
              <CardContent>
                {mergedIngredients.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No ingredients
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {mergedIngredients.map((item) => {
                      const diff = item.diff;
                      const isDeleted = diff?.type === 'delete';
                      const isAdded = diff?.type === 'add';
                      const isModified = diff?.type === 'modify';

                      const displayIngredient = item.proposed || item.current!;

                      return (
                        <li
                          key={displayIngredient.id}
                          className={cn(
                            'group flex items-start gap-2 rounded-md p-2 -mx-2 transition-colors',
                            isDeleted &&
                              'bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500',
                            isAdded &&
                              'bg-green-50 dark:bg-green-950/30 border-l-4 border-green-500',
                            isModified &&
                              'bg-yellow-50 dark:bg-yellow-950/30 border-l-4 border-yellow-500',
                          )}
                        >
                          <div className="flex-1 flex gap-2">
                            {isDeleted && (
                              <span className="text-muted-foreground line-through">
                                {item.current?.amount || ''}
                                {item.current?.unit
                                  ? ` ${item.current.unit}`
                                  : ''}{' '}
                                {item.current?.name}
                              </span>
                            )}
                            {isModified && item.current && (
                              <span className="text-muted-foreground line-through text-sm">
                                {item.current.amount || ''}
                                {item.current.unit
                                  ? ` ${item.current.unit}`
                                  : ''}{' '}
                                {item.current.name}
                              </span>
                            )}
                            {!isDeleted && (
                              <span
                                className={cn(
                                  isAdded &&
                                    'text-green-700 dark:text-green-300',
                                  isModified &&
                                    'text-yellow-700 dark:text-yellow-300',
                                )}
                              >
                                {displayIngredient.amount || ''}
                                {displayIngredient.unit
                                  ? ` ${displayIngredient.unit}`
                                  : ''}{' '}
                                {displayIngredient.name}
                              </span>
                            )}
                          </div>
                          {diff && (
                            <OperationControls
                              proposalId={diff.proposalId}
                              operationIndex={diff.operationIndex}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Ingredients</CardTitle>
                  {currentVersion && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingIngredients(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">
                  No ingredients available yet.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Steps */}
      {showSteps && (
        <>
          {isEditingSteps && currentVersion ? (
            <Card>
              <CardContent>
                <RecipeStepsEditor
                  recipeId={recipeId}
                  currentVersionId={recipe?.currentVersionId}
                  steps={currentVersion.steps}
                  onSave={() => setIsEditingSteps(false)}
                />
              </CardContent>
            </Card>
          ) : mergedSteps.length > 0 || hasPendingChanges ? (
            <Card>
              {activeTab !== 'instructions' && (
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Instructions</CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingSteps(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
              )}
              {activeTab === 'instructions' && (
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>Instructions</CardTitle>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingSteps(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  </div>
                </CardHeader>
              )}
              <CardContent>
                {mergedSteps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No steps</p>
                ) : (
                  <ol className="space-y-4">
                    {mergedSteps.map((item, index) => {
                      const diff = item.diff;
                      const isDeleted = diff?.type === 'delete';
                      const isAdded = diff?.type === 'add';
                      const isModified = diff?.type === 'modify';

                      const displayStep = item.proposed || item.current!;

                      return (
                        <li
                          key={displayStep.id}
                          className={cn(
                            'group flex gap-4 rounded-md p-2 -mx-2 transition-colors',
                            isDeleted &&
                              'bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500',
                            isAdded &&
                              'bg-green-50 dark:bg-green-950/30 border-l-4 border-green-500',
                            isModified &&
                              'bg-yellow-50 dark:bg-yellow-950/30 border-l-4 border-yellow-500',
                          )}
                        >
                          <span className="font-semibold text-muted-foreground shrink-0">
                            {index + 1}.
                          </span>
                          <div className="flex-1">
                            {isDeleted && item.current && (
                              <p className="text-muted-foreground line-through">
                                {item.current.content}
                              </p>
                            )}
                            {isModified && item.current && (
                              <p className="text-muted-foreground line-through text-sm mb-1">
                                {item.current.content}
                              </p>
                            )}
                            {!isDeleted && (
                              <p
                                className={cn(
                                  isAdded &&
                                    'text-green-700 dark:text-green-300',
                                  isModified &&
                                    'text-yellow-700 dark:text-yellow-300',
                                )}
                              >
                                {displayStep.content}
                              </p>
                            )}
                          </div>
                          {diff && (
                            <OperationControls
                              proposalId={diff.proposalId}
                              operationIndex={diff.operationIndex}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Instructions</CardTitle>
                  {currentVersion && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingSteps(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">
                  No instructions available yet.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Notes */}
      {showNotes && (
        <>
          {isEditingNotes && currentVersion ? (
            <Card>
              <CardContent>
                <RecipeNotesEditor
                  recipeId={recipeId}
                  currentVersionId={recipe?.currentVersionId}
                  notes={currentVersion.notes}
                  onSave={() => setIsEditingNotes(false)}
                />
              </CardContent>
            </Card>
          ) : mergedNotes.length > 0 || hasPendingChanges ? (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Notes</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingNotes(true)}
                  >
                    <EditIcon className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {mergedNotes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No notes</p>
                ) : (
                  <ul className="space-y-2">
                    {mergedNotes.map((item) => {
                      const diff = item.diff;
                      const isDeleted = diff?.type === 'delete';
                      const isAdded = diff?.type === 'add';
                      const isModified = diff?.type === 'modify';

                      const displayNote = item.proposed || item.current!;

                      return (
                        <li
                          key={displayNote.id}
                          className={cn(
                            'group flex items-start gap-2 rounded-md p-2 -mx-2 transition-colors',
                            isDeleted &&
                              'bg-red-50 dark:bg-red-950/30 border-l-4 border-red-500',
                            isAdded &&
                              'bg-green-50 dark:bg-green-950/30 border-l-4 border-green-500',
                            isModified &&
                              'bg-yellow-50 dark:bg-yellow-950/30 border-l-4 border-yellow-500',
                          )}
                        >
                          <div className="flex-1">
                            {isDeleted && item.current && (
                              <p className="text-muted-foreground line-through whitespace-pre-wrap">
                                {item.current.content}
                              </p>
                            )}
                            {isModified && item.current && (
                              <p className="text-muted-foreground line-through text-sm mb-1 whitespace-pre-wrap">
                                {item.current.content}
                              </p>
                            )}
                            {!isDeleted && (
                              <p
                                className={cn(
                                  'whitespace-pre-wrap',
                                  isAdded &&
                                    'text-green-700 dark:text-green-300',
                                  isModified &&
                                    'text-yellow-700 dark:text-yellow-300',
                                )}
                              >
                                {displayNote.content}
                              </p>
                            )}
                          </div>
                          {diff && (
                            <OperationControls
                              proposalId={diff.proposalId}
                              operationIndex={diff.operationIndex}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Notes</CardTitle>
                  {currentVersion && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIsEditingNotes(true)}
                    >
                      <EditIcon className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">No notes available yet.</p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Metadata */}
      {showMetadata && (
        <>
          {currentState.metadata ||
          proposed.metadata ||
          diffMetadata.metadata.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  {(['servings', 'prepTime', 'cookTime'] as const).map(
                    (field) => {
                      const currentValue = currentState.metadata?.[field];
                      const proposedValue = proposed.metadata?.[field];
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
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">
                  No details available yet.
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Empty state */}
      {section === 'all' &&
        mergedIngredients.length === 0 &&
        mergedSteps.length === 0 &&
        !currentState.notes &&
        !proposed.notes &&
        !hasPendingChanges && (
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-muted-foreground mb-4">
                This recipe is empty. Start chatting with AI to build your
                recipe!
              </p>
            </CardContent>
          </Card>
        )}
    </div>
  );
}
