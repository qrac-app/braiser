import { api } from '@convex/_generated/api';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { Authenticated, useMutation, useQuery } from 'convex/react';
import { ArrowLeftIcon, ClockIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Id } from '@convex/_generated/dataModel';
import { CollaboratorsList } from '~/components/recipes/collaborators-list';
import { ProposalsSummary } from '~/components/recipes/proposals-summary';
import { RecipeChat } from '~/components/recipes/recipe-chat';
import { RecipeDiffView } from '~/components/recipes/recipe-diff-view';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';

export const Route = createFileRoute('/_authenticated/recipes/$recipeId/')({
  component: RecipeDetail,
});

function RecipeDetail() {
  const { recipeId } = Route.useParams();
  const navigate = useNavigate();
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  const recipe = useQuery(api.recipes.getRecipe, {
    recipeId: recipeId as Id<'recipes'>,
  });
  const updateRecipeMetadata = useMutation(api.recipes.updateRecipeMetadata);

  // Sync title value when recipe changes
  useEffect(() => {
    if (recipe && !isEditingTitle) {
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

  const handleTitleClick = () => {
    if (recipe) {
      setTitleValue(recipe.title);
      setIsEditingTitle(true);
      setTitleError(null); // Clear any previous error when starting to edit
    }
  };

  const handleTitleSave = async () => {
    if (!recipe || !titleValue.trim() || titleValue.trim() === recipe.title) {
      setIsEditingTitle(false);
      return;
    }

    setIsSaving(true);
    setTitleError(null); // Clear any previous error
    try {
      await updateRecipeMetadata({
        recipeId: recipeId as Id<'recipes'>,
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
    } finally {
      setIsSaving(false);
    }
  };

  const handleTitleCancel = () => {
    if (recipe) {
      setTitleValue(recipe.title);
    }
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

  if (recipe === undefined) {
    return (
      <Authenticated>
        <main className="min-h-screen p-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center py-12">
              <p className="text-muted-foreground">Loading recipe...</p>
            </div>
          </div>
        </main>
      </Authenticated>
    );
  }

  if (recipe === null) {
    return (
      <Authenticated>
        <main className="min-h-screen p-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center py-12">
              <h2 className="text-2xl font-bold mb-2">Recipe not found</h2>
              <p className="text-muted-foreground mb-4">
                The recipe you're looking for doesn't exist or you don't have
                permission to view it.
              </p>
              <Button onClick={() => navigate({ to: '/dashboard' })}>
                <ArrowLeftIcon className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Button>
            </div>
          </div>
        </main>
      </Authenticated>
    );
  }

  return (
    <Authenticated>
      <main className="min-h-screen p-8">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="mb-6">
            <Button
              variant="ghost"
              onClick={() => navigate({ to: '/dashboard' })}
              className="mb-4"
            >
              <ArrowLeftIcon className="mr-2 h-4 w-4" />
              Back to Recipes
            </Button>
            <div className="flex justify-between items-start">
              <div className="flex-1">
                {isEditingTitle ? (
                  <Input
                    ref={titleInputRef}
                    value={titleValue}
                    onChange={(e) => setTitleValue(e.target.value)}
                    onBlur={handleTitleSave}
                    onKeyDown={handleTitleKeyDown}
                    disabled={isSaving}
                    className="text-4xl font-bold mb-2 h-auto py-2 px-3 md:text-4xl"
                  />
                ) : (
                  <h1
                    className="text-4xl font-bold mb-2 cursor-pointer hover:opacity-80 transition-opacity"
                    onClick={handleTitleClick}
                    title="Click to edit title"
                  >
                    {recipe.title}
                  </h1>
                )}
                {titleError && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertTitle>Error</AlertTitle>
                    <AlertDescription>{titleError}</AlertDescription>
                  </Alert>
                )}
                {recipe.description && (
                  <p className="text-muted-foreground text-lg mb-4">
                    {recipe.description}
                  </p>
                )}
                <div className="flex gap-4 items-center text-sm text-muted-foreground">
                  <Badge variant="outline">{recipe.visibility}</Badge>
                  <span className="flex items-center gap-1">
                    <ClockIcon className="h-4 w-4" />
                    Updated {new Date(recipe.updatedAt).toLocaleDateString()}
                  </span>
                  <Link
                    to="/recipes/$recipeId/history"
                    params={{ recipeId }}
                    className="text-primary hover:underline"
                  >
                    View History
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Two-column layout: Recipe content + Chat */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Recipe Content */}
            <div className="space-y-6">
              <ProposalsSummary recipeId={recipeId as Id<'recipes'>} />
              <RecipeDiffView recipeId={recipeId as Id<'recipes'>} />

              {/* Collaborators */}
              <CollaboratorsList recipeId={recipeId as Id<'recipes'>} />
            </div>

            {/* Chat Interface */}
            <div className="lg:sticky lg:top-8 lg:h-[calc(100vh-4rem)]">
              <RecipeChat recipeId={recipeId as Id<'recipes'>} />
            </div>
          </div>
        </div>
      </main>
    </Authenticated>
  );
}
