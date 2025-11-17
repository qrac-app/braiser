'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { StepItem } from './step-item';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { getErrorMessage } from '~/lib/error-utils';

interface Step {
  id: string;
  content: string;
  order: number;
}

interface RecipeStepsEditorProps {
  recipeId: Id<'recipes'>;
  currentVersionId: Id<'recipeVersions'> | undefined;
  steps: Array<Step>;
  onComplete: () => void;
}

export function RecipeStepsEditor({
  recipeId,
  currentVersionId,
  steps: initialSteps,
  onComplete,
}: RecipeStepsEditorProps) {
  // Clone steps to avoid mutating the prop
  const cloneSteps = (steps: Array<Step>) => steps.map((s) => ({ ...s }));

  const [steps, setSteps] = useState<Array<Step>>(() =>
    cloneSteps(initialSteps),
  );
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  // Reset state when initialSteps prop changes (only if not dirty)
  useEffect(() => {
    if (!isDirty) {
      setSteps(cloneSteps(initialSteps));
      setDeletedIds(new Set());
    }
  }, [initialSteps, isDirty]);

  const handleAddStep = () => {
    const newStep: Step = {
      id: `step-${Date.now()}-${Math.random()}`,
      content: '',
      order: (steps.length + 1) * 100,
    };
    setSteps([...steps, newStep]);
    setIsDirty(true);
  };

  const handleUpdateStep = (id: string, content: string) => {
    setSteps(
      steps.map((step) => (step.id === id ? { ...step, content } : step)),
    );
    setIsDirty(true);
  };

  const handleDeleteStep = (id: string) => {
    if (deletedIds.has(id)) {
      // Undelete
      const newDeleted = new Set(deletedIds);
      newDeleted.delete(id);
      setDeletedIds(newDeleted);
    } else {
      // Mark for deletion
      setDeletedIds(new Set([...deletedIds, id]));
    }
    setIsDirty(true);
  };

  const handleMoveStep = (id: string, direction: 'up' | 'down') => {
    const index = steps.findIndex((step) => step.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === steps.length - 1)
    ) {
      return;
    }
    const newSteps = [...steps];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newSteps[index], newSteps[newIndex]] = [
      newSteps[newIndex],
      newSteps[index],
    ];
    // Recalculate orders - create new objects instead of mutating
    const reorderedSteps = newSteps.map((step, idx) => ({
      ...step,
      order: (idx + 1) * 100,
    }));
    setSteps(reorderedSteps);
    setIsDirty(true);
  };

  const handleCancel = () => {
    setSteps(cloneSteps(initialSteps));
    setDeletedIds(new Set());
    setIsDirty(false);
    onComplete();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) {
      toast.warning('Cannot save steps', {
        description:
          "This recipe doesn't have a version yet. Please wait for the recipe to load or add ingredients first.",
      });
      return;
    }

    // Filter out deleted steps and empty ones
    const validSteps = steps
      .filter((step) => !deletedIds.has(step.id) && step.content.trim())
      .map((step, idx) => ({
        ...step,
        order: (idx + 1) * 100,
      }));

    setIsSaving(true);
    try {
      await updateRecipeVersion({
        recipeId,
        ingredients: currentVersion.ingredients,
        steps: validSteps,
        notes: currentVersion.notes,
        metadata: currentVersion.metadata,
      });
      setIsDirty(false);
      onComplete();
    } catch (error) {
      console.error('Failed to save steps:', error);
      toast.error('Failed to save steps', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const visibleSteps = steps.filter((step) => !deletedIds.has(step.id));
  const deletedSteps = steps.filter((step) => deletedIds.has(step.id));

  return (
    <div className="space-y-4">
      <CardHeader className="px-0">
        <div className="flex items-center justify-between">
          <CardTitle>Instructions</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleAddStep}>
              <PlusIcon className="h-4 w-4 mr-1" />
              Add Step
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSave}
              disabled={isSaving || !currentVersion || !currentVersionId}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <ol className="space-y-4">
        {visibleSteps.map((step, index) => (
          <StepItem
            key={step.id}
            step={step}
            index={index}
            isDeleted={deletedIds.has(step.id)}
            isFirst={index === 0}
            isLast={index === visibleSteps.length - 1}
            onUpdate={(content) => handleUpdateStep(step.id, content)}
            onMove={(direction) => handleMoveStep(step.id, direction)}
            onDelete={() => handleDeleteStep(step.id)}
          />
        ))}
      </ol>

      {deletedSteps.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Deleted (will be removed on save):
          </p>
          <ol className="space-y-1">
            {deletedSteps.map((step, index) => (
              <li
                key={step.id}
                className="flex items-start gap-2 p-2 border rounded-md opacity-50 line-through"
              >
                <span className="font-semibold text-muted-foreground shrink-0">
                  {index + 1}.
                </span>
                <span className="flex-1">{step.content}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteStep(step.id)}
                >
                  <TrashIcon className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {steps.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-4">
          No steps yet. Click "Add Step" to get started.
        </p>
      )}
    </div>
  );
}
