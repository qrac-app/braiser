'use client';

import { useEffect, useState } from 'react';
import { useForm } from '@tanstack/react-form';
import { useMutation } from 'convex/react';
import { api } from '@convex/_generated/api';
import { EditIcon, PlusIcon } from 'lucide-react';
import { toast } from 'sonner';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { getErrorMessage } from '~/lib/error-utils';

interface TagsInfoSectionProps {
  recipe: Doc<'recipes'>;
  recipeId: Id<'recipes'>;
}

export function TagsInfoSection({ recipe, recipeId }: TagsInfoSectionProps) {
  const [isEditingTagsInfo, setIsEditingTagsInfo] = useState(false);
  const updateRecipeMetadata = useMutation(
    api.recipes.updateRecipeMetadata,
  ) as any;

  const form = useForm({
    defaultValues: {
      tags: recipe.metadata?.tags || [],
      cuisine: recipe.metadata?.cuisine || '',
      difficulty: recipe.metadata?.difficulty || '',
      tagInput: '',
    },
    onSubmit: async ({ value }) => {
      const currentTags = recipe.metadata?.tags || [];
      const currentCuisine = recipe.metadata?.cuisine || '';
      const currentDifficulty = recipe.metadata?.difficulty || '';

      // Check if anything changed
      const tagsChanged =
        JSON.stringify([...value.tags].sort()) !==
        JSON.stringify([...currentTags].sort());
      const cuisineChanged = value.cuisine.trim() !== currentCuisine;
      const difficultyChanged = value.difficulty.trim() !== currentDifficulty;

      if (!tagsChanged && !cuisineChanged && !difficultyChanged) {
        setIsEditingTagsInfo(false);
        return;
      }

      try {
        await updateRecipeMetadata({
          recipeId,
          metadata: {
            tags: value.tags.length > 0 ? value.tags : undefined,
            cuisine: value.cuisine.trim() || undefined,
            difficulty: value.difficulty.trim() || undefined,
          },
        });
        setIsEditingTagsInfo(false);
      } catch (error) {
        console.error('Failed to update tags & info:', error);
        toast.error('Failed to update tags & info', {
          description: getErrorMessage(
            error instanceof Error ? error : new Error(String(error)),
          ),
        });
      }
    },
  });

  // Sync tags, cuisine, and difficulty from recipe.metadata when not editing
  useEffect(() => {
    if (!isEditingTagsInfo) {
      form.setFieldValue('tags', recipe.metadata?.tags || []);
      form.setFieldValue('cuisine', recipe.metadata?.cuisine || '');
      form.setFieldValue('difficulty', recipe.metadata?.difficulty || '');
      form.setFieldValue('tagInput', '');
    }
  }, [recipe.metadata, isEditingTagsInfo, form]);

  const handleAddTag = () => {
    const tagInput = form.getFieldValue('tagInput');
    const tags = form.getFieldValue('tags');
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      form.setFieldValue('tags', [...tags, tagInput.trim()]);
      form.setFieldValue('tagInput', '');
    }
  };

  const handleRemoveTag = (tag: string) => {
    const tags = form.getFieldValue('tags');
    form.setFieldValue(
      'tags',
      tags.filter((t) => t !== tag),
    );
  };

  const handleTagsInfoCancel = () => {
    form.setFieldValue('tags', recipe.metadata?.tags || []);
    form.setFieldValue('cuisine', recipe.metadata?.cuisine || '');
    form.setFieldValue('difficulty', recipe.metadata?.difficulty || '');
    form.setFieldValue('tagInput', '');
    setIsEditingTagsInfo(false);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Tags & Info</h3>
        {!isEditingTagsInfo && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsEditingTagsInfo(true)}
          >
            <EditIcon className="h-4 w-4 mr-1" />
            Edit
          </Button>
        )}
      </div>
      {isEditingTagsInfo ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}
          className="space-y-4"
        >
          {/* Tags */}
          <div className="space-y-2">
            <Label htmlFor="tagInput">Tags</Label>
            <form.Field name="tagInput">
              {(field) => (
                <div className="flex gap-2">
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Add a tag and press Enter"
                    disabled={form.state.isSubmitting}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddTag}
                    disabled={form.state.isSubmitting}
                  >
                    <PlusIcon className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </form.Field>
            <form.Field name="tags">
              {(field) => (
                <>
                  {field.state.value.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {field.state.value.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-muted rounded-md text-sm"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="hover:text-destructive"
                            disabled={form.state.isSubmitting}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </form.Field>
          </div>

          {/* Cuisine and Difficulty */}
          <div className="grid grid-cols-2 gap-4">
            <form.Field name="cuisine">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Cuisine</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="e.g., Italian, Mexican"
                    disabled={form.state.isSubmitting}
                  />
                </div>
              )}
            </form.Field>
            <form.Field name="difficulty">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor={field.name}>Difficulty</Label>
                  <Input
                    id={field.name}
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                    onBlur={field.handleBlur}
                    placeholder="e.g., Easy, Medium, Hard"
                    disabled={form.state.isSubmitting}
                  />
                </div>
              )}
            </form.Field>
          </div>

          {/* Save/Cancel buttons */}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleTagsInfoCancel}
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
        <div>
          {recipe.metadata &&
          ((recipe.metadata.tags?.length ?? 0) > 0 ||
            recipe.metadata.cuisine ||
            recipe.metadata.difficulty) ? (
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
          ) : (
            <p className="text-muted-foreground">
              No tags or info yet. Click Edit to add tags, cuisine, and
              difficulty.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
