'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import { EditIcon } from 'lucide-react';
import { toast } from 'sonner';
import { OperationControls } from '../operation-controls';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { cn } from '~/lib/utils';
import { getErrorMessage } from '~/lib/error-utils';

interface DetailsSectionProps {
  recipeId: Id<'recipes'>;
  currentVersion: Doc<'recipeVersions'> | null | undefined;
  proposedState:
    | {
        currentState: {
          metadata?: {
            servings?: number;
            prepTime?: number;
            cookTime?: number;
          };
        };
        proposedState: {
          metadata?: {
            servings?: number;
            prepTime?: number;
            cookTime?: number;
          };
        };
        diffMetadata: {
          metadata: Array<{
            field: string;
            type: string;
            proposalId: Id<'proposals'>;
            operationIndex: number;
          }>;
        };
      }
    | null
    | undefined;
  metadataDiffMap: Map<
    string,
    {
      field: string;
      type: string;
      proposalId: Id<'proposals'>;
      operationIndex: number;
    }
  >;
}

export function DetailsSection({
  recipeId,
  currentVersion,
  proposedState,
  metadataDiffMap,
}: DetailsSectionProps) {
  const [isEditingMetadata, setIsEditingMetadata] = useState(false);
  const updateRecipeVersionMetadata = useMutation(
    api.recipes.updateRecipeVersionMetadata,
  );

  const defaultValues = useMemo(
    () => ({
      servings: currentVersion?.metadata?.servings ?? undefined,
      prepTime: currentVersion?.metadata?.prepTime ?? undefined,
      cookTime: currentVersion?.metadata?.cookTime ?? undefined,
    }),
    [currentVersion?.metadata],
  );

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      if (!currentVersion) {
        console.error('Cannot save metadata: no current version');
        toast.warning('Cannot save metadata', {
          description:
            "This recipe doesn't have a version yet. Add ingredients or steps first.",
        });
        return;
      }

      try {
        await updateRecipeVersionMetadata({
          recipeId,
          metadata: {
            servings: value.servings,
            prepTime: value.prepTime,
            cookTime: value.cookTime,
          },
        });
        setIsEditingMetadata(false);
      } catch (error) {
        console.error('Failed to save metadata:', error);
        toast.error('Failed to save metadata', {
          description: getErrorMessage(
            error instanceof Error ? error : new Error(String(error)),
          ),
        });
      }
    },
  });

  // Sync metadata values when currentVersion changes
  useEffect(() => {
    if (!isEditingMetadata) {
      form.setFieldValue('servings', currentVersion?.metadata?.servings);
      form.setFieldValue('prepTime', currentVersion?.metadata?.prepTime);
      form.setFieldValue('cookTime', currentVersion?.metadata?.cookTime);
    }
  }, [currentVersion?.metadata, isEditingMetadata, form]);

  const hasMetadataProposals = metadataDiffMap.size > 0;
  const currentMetadata = proposedState?.currentState.metadata;
  const proposedMetadata = proposedState?.proposedState.metadata;

  const handleMetadataCancel = () => {
    form.setFieldValue('servings', currentVersion?.metadata?.servings);
    form.setFieldValue('prepTime', currentVersion?.metadata?.prepTime);
    form.setFieldValue('cookTime', currentVersion?.metadata?.cookTime);
    setIsEditingMetadata(false);
  };

  return (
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-4"
        >
          {!currentVersion && (
            <div className="rounded-md bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800 p-3 text-sm text-yellow-800 dark:text-yellow-200">
              <p>
                This recipe doesn't have a version yet. Add ingredients or steps
                first, then you can edit metadata.
              </p>
            </div>
          )}
          <div className="grid grid-cols-3 gap-4">
            <form.Field name="servings">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Servings</Label>
                  <Input
                    id={field.name}
                    type="number"
                    min="1"
                    value={field.state.value ?? ''}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value === ''
                          ? undefined
                          : parseInt(e.target.value, 10),
                      )
                    }
                    onBlur={field.handleBlur}
                    placeholder="4"
                    disabled={form.state.isSubmitting || !currentVersion}
                  />
                </div>
              )}
            </form.Field>
            <form.Field name="prepTime">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Prep Time (min)</Label>
                  <Input
                    id={field.name}
                    type="number"
                    min="0"
                    value={field.state.value ?? ''}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value === ''
                          ? undefined
                          : parseInt(e.target.value, 10),
                      )
                    }
                    onBlur={field.handleBlur}
                    placeholder="15"
                    disabled={form.state.isSubmitting || !currentVersion}
                  />
                </div>
              )}
            </form.Field>
            <form.Field name="cookTime">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Cook Time (min)</Label>
                  <Input
                    id={field.name}
                    type="number"
                    min="0"
                    value={field.state.value ?? ''}
                    onChange={(e) =>
                      field.handleChange(
                        e.target.value === ''
                          ? undefined
                          : parseInt(e.target.value, 10),
                      )
                    }
                    onBlur={field.handleBlur}
                    placeholder="30"
                    disabled={form.state.isSubmitting || !currentVersion}
                  />
                </div>
              )}
            </form.Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleMetadataCancel}
              disabled={form.state.isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={form.state.isSubmitting || !currentVersion}
            >
              {form.state.isSubmitting ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      ) : (
        <div>
          {currentVersion || hasMetadataProposals ? (
            <div className="grid grid-cols-3 gap-4">
              {(['servings', 'prepTime', 'cookTime'] as const).map((field) => {
                const currentValue =
                  currentMetadata?.[field] ?? currentVersion?.metadata?.[field];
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
                          isModified && 'text-yellow-700 dark:text-yellow-300',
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
              })}
            </div>
          ) : (
            <p className="text-muted-foreground">
              No details yet. Click Edit to add servings, prep time, and cook
              time.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
