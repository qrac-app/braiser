'use client';

import { useEffect, useState } from 'react';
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
  const [isSavingTagsInfo, setIsSavingTagsInfo] = useState(false);
  const [tags, setTags] = useState<Array<string>>([]);
  const [cuisine, setCuisine] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [tagInput, setTagInput] = useState('');
  const updateRecipeMetadata = useMutation(
    api.recipes.updateRecipeMetadata,
  ) as any;

  // Sync tags, cuisine, and difficulty from recipe.metadata when not editing
  useEffect(() => {
    if (!isEditingTagsInfo) {
      setTags(recipe.metadata?.tags || []);
      setCuisine(recipe.metadata?.cuisine || '');
      setDifficulty(recipe.metadata?.difficulty || '');
    }
  }, [recipe.metadata, isEditingTagsInfo]);

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleTagsInfoSave = async () => {
    const currentTags = recipe.metadata?.tags || [];
    const currentCuisine = recipe.metadata?.cuisine || '';
    const currentDifficulty = recipe.metadata?.difficulty || '';

    // Check if anything changed
    const tagsChanged =
      JSON.stringify([...tags].sort()) !==
      JSON.stringify([...currentTags].sort());
    const cuisineChanged = cuisine.trim() !== currentCuisine;
    const difficultyChanged = difficulty.trim() !== currentDifficulty;

    if (!tagsChanged && !cuisineChanged && !difficultyChanged) {
      setIsEditingTagsInfo(false);
      return;
    }

    setIsSavingTagsInfo(true);
    try {
      await updateRecipeMetadata({
        recipeId,
        metadata: {
          tags: tags.length > 0 ? tags : undefined,
          cuisine: cuisine.trim() || undefined,
          difficulty: difficulty.trim() || undefined,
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
    } finally {
      setIsSavingTagsInfo(false);
    }
  };

  const handleTagsInfoCancel = () => {
    setTags(recipe.metadata?.tags || []);
    setCuisine(recipe.metadata?.cuisine || '');
    setDifficulty(recipe.metadata?.difficulty || '');
    setTagInput('');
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
        <div className="space-y-4">
          {/* Tags */}
          <div className="space-y-2">
            <Label htmlFor="tags">Tags</Label>
            <div className="flex gap-2">
              <Input
                id="tags"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Add a tag and press Enter"
                disabled={isSavingTagsInfo}
              />
              <Button
                type="button"
                variant="outline"
                onClick={handleAddTag}
                disabled={isSavingTagsInfo}
              >
                <PlusIcon className="h-4 w-4" />
              </Button>
            </div>
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-muted rounded-md text-sm"
                  >
                    {tag}
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-destructive"
                      disabled={isSavingTagsInfo}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Cuisine and Difficulty */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="cuisine">Cuisine</Label>
              <Input
                id="cuisine"
                value={cuisine}
                onChange={(e) => setCuisine(e.target.value)}
                placeholder="e.g., Italian, Mexican"
                disabled={isSavingTagsInfo}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="difficulty">Difficulty</Label>
              <Input
                id="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                placeholder="e.g., Easy, Medium, Hard"
                disabled={isSavingTagsInfo}
              />
            </div>
          </div>

          {/* Save/Cancel buttons */}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleTagsInfoCancel}
              disabled={isSavingTagsInfo}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleTagsInfoSave}
              disabled={isSavingTagsInfo}
            >
              {isSavingTagsInfo ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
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
