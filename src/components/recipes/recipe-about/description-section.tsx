'use client';

import { useEffect, useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import { EditIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { getErrorMessage } from '~/lib/error-utils';

interface DescriptionSectionProps {
  recipe: Doc<'recipes'>;
  recipeId: Id<'recipes'>;
}

export function DescriptionSection({
  recipe,
  recipeId,
}: DescriptionSectionProps) {
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [descriptionValue, setDescriptionValue] = useState(
    recipe.description || '',
  );
  const [isSavingDescription, setIsSavingDescription] = useState(false);
  const updateRecipeMetadata = useMutation(
    api.recipes.updateRecipeMetadata,
  ) as any;

  // Sync description value when recipe changes
  useEffect(() => {
    if (!isEditingDescription) {
      setDescriptionValue(recipe.description || '');
    }
  }, [recipe.description, isEditingDescription]);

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
      toast.error('Failed to update description', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsSavingDescription(false);
    }
  };

  const handleDescriptionCancel = () => {
    setDescriptionValue(recipe.description || '');
    setIsEditingDescription(false);
  };

  return (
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
          {recipe.description || 'No description yet. Click Edit to add one.'}
        </p>
      )}
    </div>
  );
}
