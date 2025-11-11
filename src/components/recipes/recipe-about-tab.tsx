'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { EditIcon } from 'lucide-react';
import { OperationControls } from './operation-controls';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Separator } from '~/components/ui/separator';
import { cn } from '~/lib/utils';

interface RecipeAboutTabProps {
  recipe: Doc<'recipes'>;
  currentVersion: Doc<'recipeVersions'> | null | undefined;
}

export function RecipeAboutTab({
  recipe,
  currentVersion,
}: RecipeAboutTabProps) {
  const recipeId = recipe._id;
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState(
    recipe.description || '',
  );
  const [isEditingMetadata, setIsEditingMetadata] = useState(false);
  const [isSavingDescription, setIsSavingDescription] = useState(false);
  const [isSavingMetadata, setIsSavingMetadata] = useState(false);
  const [servings, setServings] = useState<number | undefined>(undefined);
  const [prepTime, setPrepTime] = useState<number | undefined>(undefined);
  const [cookTime, setCookTime] = useState<number | undefined>(undefined);
  const updateRecipeMetadata = useMutation(
    api.recipes.updateRecipeMetadata,
  ) as any;
  const updateRecipeVersion = useMutation(
    api.recipes.updateRecipeVersion,
  ) as any;
  const proposedState = useQuery(api.proposals.getProposedRecipeState, {
    recipeId,
  });

  // Sync description value when recipe changes
  useEffect(() => {
    if (!isEditingDescription) {
      setDescriptionValue(recipe.description || '');
    }
  }, [recipe.description, isEditingDescription]);

  // Sync metadata values when currentVersion changes
  useEffect(() => {
    if (!isEditingMetadata) {
      setServings(currentVersion?.metadata?.servings);
      setPrepTime(currentVersion?.metadata?.prepTime);
      setCookTime(currentVersion?.metadata?.cookTime);
    }
  }, [currentVersion?.metadata, isEditingMetadata]);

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

  const currentMetadata = proposedState?.currentState.metadata;
  const proposedMetadata = proposedState?.proposedState.metadata;

  const handleDescriptionSave = async () => {
    if (descriptionValue.trim() === recipe.description) {
      setIsEditingDescription(false);
      return;
    }

    setIsSavingDescription(true);
    try {
      await updateRecipeMetadata({
        recipeId,
        description: descriptionValue.trim() || undefined,
      });
      setIsEditingDescription(false);
    } catch (error) {
      console.error('Failed to update description:', error);
    } finally {
      setIsSavingDescription(false);
    }
  };

  const handleDescriptionCancel = () => {
    setDescriptionValue(recipe.description || '');
    setIsEditingDescription(false);
  };

  const handleMetadataSave = async () => {
    if (!currentVersion || !recipe.currentVersionId) {
      console.error('Cannot save metadata: no current version');
      return;
    }

    setIsSavingMetadata(true);
    try {
      await updateRecipeVersion({
        recipeId,
        ingredients: currentVersion.ingredients,
        steps: currentVersion.steps,
        notes: currentVersion.notes,
        metadata: {
          servings: servings,
          prepTime: prepTime,
          cookTime: cookTime,
        },
      });
      setIsEditingMetadata(false);
    } catch (error) {
      console.error('Failed to save metadata:', error);
    } finally {
      setIsSavingMetadata(false);
    }
  };

  const handleMetadataCancel = () => {
    setServings(currentVersion?.metadata?.servings);
    setPrepTime(currentVersion?.metadata?.prepTime);
    setCookTime(currentVersion?.metadata?.cookTime);
    setIsEditingMetadata(false);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent>
          <div className="space-y-6">
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-lg font-semibold">Description</h3>
                {!isEditingDescription && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingDescription(true)}
                  >
                    <EditIcon className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                )}
              </div>
              {isEditingDescription ? (
                <div className="space-y-2">
                  <Input
                    value={descriptionValue}
                    onChange={(e) => setDescriptionValue(e.target.value)}
                    placeholder="Recipe description"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.ctrlKey) {
                        handleDescriptionSave();
                      } else if (e.key === 'Escape') {
                        handleDescriptionCancel();
                      }
                    }}
                    disabled={isSavingDescription}
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleDescriptionCancel}
                      disabled={isSavingDescription}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleDescriptionSave}
                      disabled={isSavingDescription}
                    >
                      {isSavingDescription ? 'Saving...' : 'Save'}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground">
                  {recipe.description ||
                    'No description yet. Click Edit to add one.'}
                </p>
              )}
            </div>
            <Separator />
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">Details</h3>
                {!isEditingMetadata && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditingMetadata(true)}
                  >
                    <EditIcon className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                )}
              </div>
              {isEditingMetadata ? (
                <div className="space-y-4">
                  {!currentVersion && (
                    <div className="rounded-md bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800 p-3 text-sm text-yellow-800 dark:text-yellow-200">
                      <p>
                        This recipe doesn't have a version yet. Add ingredients
                        or steps first, then you can edit metadata.
                      </p>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="servings">Servings</Label>
                      <Input
                        id="servings"
                        type="number"
                        min="1"
                        value={servings || ''}
                        onChange={(e) =>
                          setServings(
                            e.target.value
                              ? parseInt(e.target.value)
                              : undefined,
                          )
                        }
                        placeholder="4"
                        disabled={isSavingMetadata || !currentVersion}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="prepTime">Prep Time (min)</Label>
                      <Input
                        id="prepTime"
                        type="number"
                        min="0"
                        value={prepTime || ''}
                        onChange={(e) =>
                          setPrepTime(
                            e.target.value
                              ? parseInt(e.target.value)
                              : undefined,
                          )
                        }
                        placeholder="15"
                        disabled={isSavingMetadata || !currentVersion}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="cookTime">Cook Time (min)</Label>
                      <Input
                        id="cookTime"
                        type="number"
                        min="0"
                        value={cookTime || ''}
                        onChange={(e) =>
                          setCookTime(
                            e.target.value
                              ? parseInt(e.target.value)
                              : undefined,
                          )
                        }
                        placeholder="30"
                        disabled={isSavingMetadata || !currentVersion}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleMetadataCancel}
                      disabled={isSavingMetadata}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleMetadataSave}
                      disabled={isSavingMetadata || !currentVersion}
                    >
                      {isSavingMetadata ? 'Saving...' : 'Save'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div>
                  {currentVersion || hasMetadataProposals ? (
                    <div className="grid grid-cols-3 gap-4">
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
                                    isAdded &&
                                      'text-green-700 dark:text-green-300',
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
                  ) : (
                    <p className="text-muted-foreground">
                      No details yet. Click Edit to add servings, prep time, and
                      cook time.
                    </p>
                  )}
                </div>
              )}
            </div>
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
