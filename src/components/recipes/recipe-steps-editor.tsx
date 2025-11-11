'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { Textarea } from '~/components/ui/textarea';
import { cn } from '~/lib/utils';

interface Step {
  id: string;
  content: string;
  order: number;
}

interface RecipeStepsEditorProps {
  recipeId: Id<'recipes'>;
  currentVersionId: Id<'recipeVersions'> | undefined;
  steps: Array<Step>;
  onSave: () => void;
}

export function RecipeStepsEditor({
  recipeId,
  currentVersionId,
  steps: initialSteps,
  onSave,
}: RecipeStepsEditorProps) {
  const [steps, setSteps] = useState<Array<Step>>(initialSteps);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  const handleAddStep = () => {
    const newStep: Step = {
      id: `step-${Date.now()}-${Math.random()}`,
      content: '',
      order: (steps.length + 1) * 100,
    };
    setSteps([...steps, newStep]);
  };

  const handleUpdateStep = (id: string, content: string) => {
    setSteps(
      steps.map((step) => (step.id === id ? { ...step, content } : step)),
    );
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
    // Recalculate orders
    newSteps.forEach((step, idx) => {
      step.order = (idx + 1) * 100;
    });
    setSteps(newSteps);
  };

  const handleCancel = () => {
    setSteps(initialSteps);
    setDeletedIds(new Set());
    onSave();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) return;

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
      onSave();
    } catch (error) {
      console.error('Failed to save steps:', error);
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
              disabled={isSaving}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <ol className="space-y-4">
        {visibleSteps.map((step, index) => (
          <li
            key={step.id}
            className={cn(
              'flex gap-4 p-2 border rounded-md',
              deletedIds.has(step.id) && 'opacity-50 line-through',
            )}
          >
            <div className="flex gap-1 mt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleMoveStep(step.id, 'up')}
                disabled={index === 0}
              >
                <ArrowUpIcon className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleMoveStep(step.id, 'down')}
                disabled={index === visibleSteps.length - 1}
              >
                <ArrowDownIcon className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex-1 flex gap-2">
              <span className="font-semibold text-muted-foreground shrink-0">
                {index + 1}.
              </span>
              <Textarea
                value={step.content}
                onChange={(e) => handleUpdateStep(step.id, e.target.value)}
                placeholder={`Step ${index + 1}`}
                className="flex-1 min-h-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteStep(step.id)}
              >
                <TrashIcon className="h-4 w-4" />
              </Button>
            </div>
          </li>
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
