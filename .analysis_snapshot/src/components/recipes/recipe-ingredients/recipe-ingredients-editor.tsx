'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { IngredientItem } from './ingredient-item';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { getErrorMessage } from '~/lib/error-utils';

interface Ingredient {
  id: string;
  name: string;
  amount?: string;
  unit?: string;
  order: number;
}

interface RecipeIngredientsEditorProps {
  recipeId: Id<'recipes'>;
  currentVersionId: Id<'recipeVersions'> | undefined;
  ingredients: Array<Ingredient>;
  onComplete: () => void;
}

export function RecipeIngredientsEditor({
  recipeId,
  currentVersionId,
  ingredients: initialIngredients,
  onComplete,
}: RecipeIngredientsEditorProps) {
  // Clone ingredients to avoid mutating the prop
  const cloneIngredients = (ingredients: Array<Ingredient>) =>
    ingredients.map((i) => ({ ...i }));

  const [ingredients, setIngredients] = useState<Array<Ingredient>>(() =>
    cloneIngredients(initialIngredients),
  );
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  // Reset state when initialIngredients prop changes (only if not dirty)
  useEffect(() => {
    if (!isDirty) {
      setIngredients(cloneIngredients(initialIngredients));
      setDeletedIds(new Set());
      setEditingId(null);
    }
  }, [initialIngredients, isDirty]);

  const handleAddIngredient = () => {
    const newIngredient: Ingredient = {
      id: `ing-${Date.now()}-${Math.random()}`,
      name: '',
      amount: '',
      unit: '',
      order: (ingredients.length + 1) * 100,
    };
    setIngredients([...ingredients, newIngredient]);
    setEditingId(newIngredient.id);
    setIsDirty(true);
  };

  const handleUpdateIngredient = (
    id: string,
    field: 'name' | 'amount' | 'unit',
    value: string,
  ) => {
    setIngredients(
      ingredients.map((ing) =>
        ing.id === id ? { ...ing, [field]: value } : ing,
      ),
    );
    setIsDirty(true);
  };

  const handleDeleteIngredient = (id: string) => {
    if (deletedIds.has(id)) {
      // Undelete
      const newDeleted = new Set(deletedIds);
      newDeleted.delete(id);
      setDeletedIds(newDeleted);
    } else {
      // Mark for deletion
      setDeletedIds(new Set([...deletedIds, id]));
      setEditingId(null);
    }
    setIsDirty(true);
  };

  const handleMoveIngredient = (id: string, direction: 'up' | 'down') => {
    const index = ingredients.findIndex((ing) => ing.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === ingredients.length - 1)
    ) {
      return;
    }
    const newIngredients = [...ingredients];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newIngredients[index], newIngredients[newIndex]] = [
      newIngredients[newIndex],
      newIngredients[index],
    ];
    // Recalculate orders - create new objects instead of mutating
    const reorderedIngredients = newIngredients.map((ing, idx) => ({
      ...ing,
      order: (idx + 1) * 100,
    }));
    setIngredients(reorderedIngredients);
    setIsDirty(true);
  };

  const handleCancel = () => {
    setIngredients(cloneIngredients(initialIngredients));
    setDeletedIds(new Set());
    setEditingId(null);
    setIsDirty(false);
    onComplete();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) {
      toast.warning('Cannot save ingredients', {
        description:
          "This recipe doesn't have a version yet. Please wait for the recipe to load.",
      });
      return;
    }

    // Filter out deleted ingredients and empty ones
    const validIngredients = ingredients
      .filter((ing) => !deletedIds.has(ing.id) && ing.name.trim())
      .map((ing, idx) => ({
        ...ing,
        order: (idx + 1) * 100,
        amount: ing.amount?.trim() || undefined,
        unit: ing.unit?.trim() || undefined,
      }));

    setIsSaving(true);
    try {
      await updateRecipeVersion({
        recipeId,
        ingredients: validIngredients,
        steps: currentVersion.steps,
        notes: currentVersion.notes,
        metadata: currentVersion.metadata,
      });
      setIsDirty(false);
      onComplete();
    } catch (error) {
      console.error('Failed to save ingredients:', error);
      toast.error('Failed to save ingredients', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const visibleIngredients = ingredients.filter(
    (ing) => !deletedIds.has(ing.id),
  );
  const deletedIngredients = ingredients.filter((ing) =>
    deletedIds.has(ing.id),
  );

  return (
    <div className="space-y-4">
      <CardHeader className="px-0">
        <div className="flex items-center justify-between">
          <CardTitle>Ingredients</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleAddIngredient}>
              <PlusIcon className="h-4 w-4 mr-1" />
              Add Ingredient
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

      <ul className="space-y-2">
        {visibleIngredients.map((ing, index) => (
          <IngredientItem
            key={ing.id}
            ingredient={ing}
            index={index}
            isEditing={editingId === ing.id}
            isDeleted={deletedIds.has(ing.id)}
            isFirst={index === 0}
            isLast={index === visibleIngredients.length - 1}
            onUpdate={(field, value) =>
              handleUpdateIngredient(ing.id, field, value)
            }
            onMove={(direction) => handleMoveIngredient(ing.id, direction)}
            onDelete={() => handleDeleteIngredient(ing.id)}
            onStartEdit={() => setEditingId(ing.id)}
            onStopEdit={() => setEditingId(null)}
          />
        ))}
      </ul>

      {deletedIngredients.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Deleted (will be removed on save):
          </p>
          <ul className="space-y-1">
            {deletedIngredients.map((ing) => (
              <li
                key={ing.id}
                className="flex items-center gap-2 p-2 border rounded-md opacity-50 line-through"
              >
                <span className="flex-1">
                  {ing.amount || ''}
                  {ing.amount && ing.unit ? ' ' : ''}
                  {ing.unit || ''}
                  {(ing.amount || ing.unit) && ing.name ? ' ' : ''}
                  {ing.name}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteIngredient(ing.id)}
                >
                  <TrashIcon className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ingredients.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-4">
          No ingredients yet. Click "Add Ingredient" to get started.
        </p>
      )}
    </div>
  );
}
