import type { api } from '@convex/_generated/api';
import type { useQuery } from 'convex/react';
import { Badge } from '~/components/ui/badge';
import { Card, CardContent } from '~/components/ui/card';

interface RecipeAboutTabProps {
  recipe: NonNullable<
    ReturnType<typeof useQuery<typeof api.recipes.getRecipe>>
  >;
  currentVersion: ReturnType<
    typeof useQuery<typeof api.recipes.getCurrentVersion>
  >;
}

export function RecipeAboutTab({
  recipe,
  currentVersion,
}: RecipeAboutTabProps) {
  // Merge metadata from both recipe and currentVersion to check for content
  const metadata = {
    ...recipe.metadata,
    ...currentVersion?.metadata,
  };

  const hasContent =
    recipe.description ||
    metadata.tags?.length ||
    metadata.cuisine ||
    metadata.difficulty ||
    metadata.servings ||
    metadata.prepTime ||
    metadata.cookTime;

  if (!hasContent) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">
            Create your recipe with Recipe Assistant to get started.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <div className="space-y-6">
          {recipe.description && (
            <div>
              <h3 className="text-lg font-semibold mb-2">Description</h3>
              <p className="text-muted-foreground">{recipe.description}</p>
            </div>
          )}
          {currentVersion && (
            <div>
              <div className="grid grid-cols-2 gap-4">
                {currentVersion.metadata?.servings && (
                  <div>
                    <span className="text-sm text-muted-foreground">
                      Servings:
                    </span>{' '}
                    <span className="font-medium">
                      {currentVersion.metadata.servings}
                    </span>
                  </div>
                )}
                {currentVersion.metadata?.prepTime && (
                  <div>
                    <span className="text-sm text-muted-foreground">
                      Prep Time:
                    </span>{' '}
                    <span className="font-medium">
                      {currentVersion.metadata.prepTime} min
                    </span>
                  </div>
                )}
                {currentVersion.metadata?.cookTime && (
                  <div>
                    <span className="text-sm text-muted-foreground">
                      Cook Time:
                    </span>{' '}
                    <span className="font-medium">
                      {currentVersion.metadata.cookTime} min
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
          {recipe.metadata && (
            <div>
              <h3 className="text-lg font-semibold mb-2">Tags & Info</h3>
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
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
