'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  EditIcon,
  PlusIcon,
  TrashIcon,
} from 'lucide-react';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { cn } from '~/lib/utils';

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
  onSave: () => void;
}

export function RecipeIngredientsEditor({
  recipeId,
  currentVersionId,
  ingredients: initialIngredients,
  onSave,
}: RecipeIngredientsEditorProps) {
  const [ingredients, setIngredients] =
    useState<Array<Ingredient>>(initialIngredients);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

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
    // Recalculate orders
    newIngredients.forEach((ing, idx) => {
      ing.order = (idx + 1) * 100;
    });
    setIngredients(newIngredients);
  };

  const handleCancel = () => {
    setIngredients(initialIngredients);
    setDeletedIds(new Set());
    setEditingId(null);
    onSave();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) return;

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
      onSave();
    } catch (error) {
      console.error('Failed to save ingredients:', error);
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
              disabled={isSaving}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <ul className="space-y-2">
        {visibleIngredients.map((ing, index) => {
          const isEditing = editingId === ing.id;
          return (
            <li
              key={ing.id}
              className={cn(
                'flex items-start gap-2 p-2 border rounded-md',
                isEditing && 'bg-muted',
                deletedIds.has(ing.id) && 'opacity-50 line-through',
              )}
            >
              <div className="flex gap-1 mt-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleMoveIngredient(ing.id, 'up')}
                  disabled={index === 0}
                >
                  <ArrowUpIcon className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleMoveIngredient(ing.id, 'down')}
                  disabled={index === visibleIngredients.length - 1}
                >
                  <ArrowDownIcon className="h-4 w-4" />
                </Button>
              </div>
              {isEditing ? (
                <div className="flex-1 grid grid-cols-3 gap-2">
                  <Input
                    placeholder="Amount"
                    value={ing.amount || ''}
                    onChange={(e) =>
                      handleUpdateIngredient(ing.id, 'amount', e.target.value)
                    }
                    autoFocus
                  />
                  <Input
                    placeholder="Unit"
                    value={ing.unit || ''}
                    onChange={(e) =>
                      handleUpdateIngredient(ing.id, 'unit', e.target.value)
                    }
                  />
                  <div className="flex gap-2">
                    <Input
                      placeholder="Name"
                      value={ing.name}
                      onChange={(e) =>
                        handleUpdateIngredient(ing.id, 'name', e.target.value)
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingId(null)}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex gap-2 items-center">
                  <span className="flex-1">
                    {ing.amount || ''}
                    {ing.amount && ing.unit ? ' ' : ''}
                    {ing.unit || ''}
                    {(ing.amount || ing.unit) && ing.name ? ' ' : ''}
                    {ing.name || 'Click to edit'}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditingId(ing.id)}
                  >
                    <EditIcon className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteIngredient(ing.id)}
              >
                <TrashIcon className="h-4 w-4" />
              </Button>
            </li>
          );
        })}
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
