'use client';

import { useEffect, useState } from 'react';
import { useForm } from '@tanstack/react-form';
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
  const updateRecipeMetadata = useMutation(
    api.recipes.updateRecipeMetadata,
  ) as any;

  const form = useForm({
    defaultValues: {
      description: recipe.description || '',
    },
    onSubmit: async ({ value }) => {
      if (value.description.trim() === recipe.description) {
        setIsEditingDescription(false);
        return;
      }

      try {
        await updateRecipeMetadata({
          recipeId,
          description: value.description.trim() || undefined,
        });
        setIsEditingDescription(false);
      } catch (error) {
        console.error('Failed to update description:', error);
        toast.error('Failed to update description', {
          description: getErrorMessage(
            error instanceof Error ? error : new Error(String(error)),
          ),
        });
      }
    },
  });

  // Sync description value when recipe changes
  useEffect(() => {
    if (!isEditingDescription) {
      form.setFieldValue('description', recipe.description || '');
    }
  }, [recipe.description, isEditingDescription, form]);

  const handleDescriptionCancel = () => {
    form.setFieldValue('description', recipe.description || '');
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
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-2"
        >
          <form.Field name="description">
            {(field) => (
              <Input
                value={field.state.value}
                onChange={(e) => field.handleChange(e.target.value)}
                onBlur={field.handleBlur}
                placeholder="Recipe description"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.ctrlKey) {
                    e.preventDefault();
                    form.handleSubmit();
                  } else if (e.key === 'Escape') {
                    handleDescriptionCancel();
                  }
                }}
                disabled={form.state.isSubmitting}
              />
            )}
          </form.Field>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDescriptionCancel}
              disabled={form.state.isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={form.state.isSubmitting}>
              {form.state.isSubmitting ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-muted-foreground">
          {recipe.description || 'No description yet. Click Edit to add one.'}
        </p>
      )}
    </div>
  );
}
