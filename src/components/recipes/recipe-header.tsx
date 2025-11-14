import { api } from '@convex/_generated/api';
import { useAction, useMutation } from 'convex/react';
import { ClockIcon, Loader2Icon, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import type { useQuery } from 'convex/react';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { getErrorMessage } from '~/lib/error-utils';
import { cn } from '~/lib/utils';

interface RecipeHeaderProps {
  recipe: NonNullable<
    ReturnType<typeof useQuery<typeof api.recipes.getRecipe>>
  >;
  recipeId: Id<'recipes'>;
  showChatButton: boolean;
  onShowChat: () => void;
}

export function RecipeHeader({
  recipe,
  recipeId,
  showChatButton,
  onShowChat,
}: RecipeHeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const updateRecipeMetadata = useMutation(api.recipes.updateRecipeMetadata);
  const getImageUrl = useAction(api.recipeImages.getImageUrl);
  const [primaryImageUrl, setPrimaryImageUrl] = useState<string | null>(null);
  const [isLoadingImage, setIsLoadingImage] = useState(false);

  // Sync title value when recipe changes
  useEffect(() => {
    if (!isEditingTitle) {
      setTitleValue(recipe.title);
    }
  }, [recipe, isEditingTitle]);

  // Focus input when entering edit mode
  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [isEditingTitle]);

  // Auto-dismiss error after 5 seconds
  useEffect(() => {
    if (titleError) {
      const timer = setTimeout(() => {
        setTitleError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [titleError]);

  // Fetch primary image URL
  useEffect(() => {
    if (!recipe.primaryImageId) {
      setPrimaryImageUrl(null);
      setIsLoadingImage(false);
      return;
    }

    let cancelled = false;

    setIsLoadingImage(true);
    getImageUrl({ imageId: recipe.primaryImageId })
      .then((url) => {
        if (!cancelled) {
          setPrimaryImageUrl(url);
          setIsLoadingImage(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error('Failed to load primary image:', error);
          setPrimaryImageUrl(null);
          setIsLoadingImage(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [recipe.primaryImageId, getImageUrl]);

  const handleTitleClick = () => {
    setTitleValue(recipe.title);
    setIsEditingTitle(true);
    setTitleError(null); // Clear any previous error when starting to edit
  };

  const handleTitleSave = async () => {
    if (!titleValue.trim() || titleValue.trim() === recipe.title) {
      setIsEditingTitle(false);
      return;
    }

    setIsSaving(true);
    setTitleError(null); // Clear any previous error
    try {
      await updateRecipeMetadata({
        recipeId,
        title: titleValue.trim(),
      });
      setIsEditingTitle(false);
    } catch (error) {
      console.error('Failed to update recipe title:', error);
      // Reset to original title on error
      setTitleValue(recipe.title);
      setIsEditingTitle(false);
      // Set user-facing error message
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error occurred';
      setTitleError(
        `Failed to update recipe title. ${errorMessage !== 'Unknown error occurred' ? errorMessage : 'Please try again.'}`,
      );
      // Also show toast notification
      toast.error('Failed to update recipe title', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTitleCancel = () => {
    setTitleValue(recipe.title);
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleTitleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleTitleCancel();
    }
  };

  return (
    <div className="sticky top-0 z-10 bg-background pb-3 mb-3 shrink-0 -mx-4 px-4">
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            {isEditingTitle ? (
              <Input
                ref={titleInputRef}
                value={titleValue}
                onChange={(e) => setTitleValue(e.target.value)}
                onBlur={handleTitleSave}
                onKeyDown={handleTitleKeyDown}
                disabled={isSaving}
                className="text-4xl font-bold h-auto py-2 px-3 md:text-4xl w-auto min-w-[200px]"
              />
            ) : (
              <h1
                className="text-4xl font-bold cursor-pointer hover:opacity-80 transition-opacity w-fit"
                onClick={handleTitleClick}
                title="Click to edit title"
              >
                {recipe.title}
              </h1>
            )}
          </div>
          {titleError && (
            <Alert variant="destructive" className="mb-2">
              <AlertTitle>Error</AlertTitle>
              <AlertDescription>{titleError}</AlertDescription>
            </Alert>
          )}
          {recipe.description && (
            <p className="text-muted-foreground text-lg mb-1">
              {recipe.description}
            </p>
          )}
          <div className="flex gap-4 items-center text-sm text-muted-foreground">
            <Badge variant="outline">{recipe.visibility}</Badge>
            <span className="flex items-center gap-1">
              <ClockIcon className="h-4 w-4" />
              Updated {new Date(recipe.updatedAt).toLocaleDateString()}
            </span>
          </div>
        </div>
        {/* Primary Image - Right side, limited size */}
        {primaryImageUrl && (
          <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 overflow-hidden rounded-lg bg-muted">
            <img
              src={primaryImageUrl}
              alt={recipe.title}
              className="h-full w-full object-cover"
            />
          </div>
        )}
        {isLoadingImage && (
          <div className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 flex items-center justify-center rounded-lg bg-muted">
            <Loader2Icon className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}
        {/* Recipe Assistant Button - Right side, after image */}
        <div
          className={cn(
            'shrink-0 transition-opacity duration-300',
            showChatButton ? 'opacity-100' : 'opacity-0 pointer-events-none',
          )}
        >
          <Button
            variant="outline"
            size="sm"
            onClick={onShowChat}
            className={cn(
              'flex items-center gap-2',
              showChatButton
                ? 'animate-in slide-in-from-right-5 fade-in-0 duration-300'
                : '',
            )}
            tabIndex={showChatButton ? 0 : -1}
            aria-hidden={!showChatButton}
          >
            <Sparkles className="h-4 w-4" />
            Recipe Assistant
          </Button>
        </div>
      </div>
    </div>
  );
}
