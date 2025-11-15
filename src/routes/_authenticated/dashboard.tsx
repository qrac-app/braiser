import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { Authenticated, useAction, useQuery } from 'convex/react';
import { useEffect, useRef, useState } from 'react';
import { ChevronDownIcon, PlusIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import { CreateRecipeDialog } from '~/components/recipes/create-recipe-dialog';
import { useAutumnFeatures } from '~/components/settings/settings-hooks';
import { DashboardSkeleton } from '~/components/ui/dashboard-skeleton';

export const Route = createFileRoute('/_authenticated/dashboard')({
  loader: async ({ context }) => {
    // Prefetch recipes data - ConvexQueryClient will handle caching via QueryClient
    // Using the ConvexReactClient directly which is connected to QueryClient
    await context.convexClient.query(api.recipes.listRecipes, {});
  },
  pendingComponent: DashboardSkeleton,
  errorComponent: ({ error, reset }) => (
    <Authenticated>
      <main className="min-h-screen p-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col items-center justify-center py-12 space-y-4">
            <h2 className="text-2xl font-bold">Error loading recipes</h2>
            <p className="text-muted-foreground text-center max-w-md">
              {error.message ||
                'Something went wrong while loading your recipes'}
            </p>
            <Button onClick={reset}>Try Again</Button>
          </div>
        </div>
      </main>
    </Authenticated>
  ),
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  const recipes = useQuery(api.recipes.listRecipes, {}) ?? [];
  const createRecipe = useAction(api.recipes.createRecipe);
  const getImageUrl = useAction(api.recipeImages.getImageUrl);

  // Check recipe limit
  const { recipeAccess, recipeUsage, refetch } = useAutumnFeatures();

  const [imageUrls, setImageUrls] = useState<Map<Id<'recipes'>, string | null>>(
    new Map(),
  );
  const runIdRef = useRef(0);

  // Fetch primary image URLs for recipes
  useEffect(() => {
    if (recipes.length === 0) return;

    const currentRunId = ++runIdRef.current;

    const fetchImageUrls = async () => {
      const urlMap = new Map<Id<'recipes'>, string | null>();
      const promises = recipes
        .filter((recipe) => recipe.primaryImageId)
        .map(async (recipe) => {
          try {
            const url = await getImageUrl({
              imageId: recipe.primaryImageId!,
            });
            // Only update if this run is still current
            if (currentRunId === runIdRef.current) {
              urlMap.set(recipe._id, url);
            }
          } catch (error) {
            // Only update if this run is still current (don't set null for cancelled runs)
            if (currentRunId === runIdRef.current) {
              console.error('Failed to load image URL:', error);
              urlMap.set(recipe._id, null);
            }
          }
        });

      await Promise.all(promises);
      // Only update state if this run is still current
      if (currentRunId === runIdRef.current) {
        setImageUrls(urlMap);
      }
    };

    fetchImageUrls();

    // Cleanup: invalidate the token so only the latest invocation updates state
    return () => {
      runIdRef.current++;
    };
  }, [recipes, getImageUrl]);

  const handleCreateRecipe = async () => {
    if (isCreating) return;
    // Double-check on client side before making the call
    if (recipeAccess && !recipeAccess.allowed) {
      return;
    }
    setIsCreating(true);
    try {
      const result = await createRecipe({
        title: 'New Recipe',
        ingredients: [],
        steps: [],
      });
      // Refetch Autumn features to update limit UI immediately
      refetch();
      navigate({ to: `/recipes/${result.recipeId}` });
    } catch (error) {
      console.error('Failed to create recipe:', error);
      setIsCreating(false);
    }
  };

  // Determine if create button should be disabled
  const canCreateRecipe = recipeAccess?.allowed !== false;
  const isDisabled = isCreating || !canCreateRecipe;

  // Create message for when limit is reached
  const limitMessage = !canCreateRecipe
    ? recipeUsage
      ? `Recipe limit reached (${recipeUsage.current}/${recipeUsage.limit ?? '∞'}). Upgrade to Pro for more recipes.`
      : 'Recipe limit reached. Upgrade to Pro for more recipes.'
    : null;

  return (
    <Authenticated>
      <main className="min-h-screen p-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col items-end gap-2 mb-8">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button disabled={isDisabled}>
                  <PlusIcon className="mr-2 h-4 w-4" />
                  Create Recipe
                  <ChevronDownIcon className="ml-2 h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={handleCreateRecipe}
                  disabled={!canCreateRecipe}
                >
                  Create Empty Recipe
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setIsCreateDialogOpen(true)}
                  disabled={!canCreateRecipe}
                >
                  Create Recipe with Form
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {limitMessage && (
              <p className="text-sm text-muted-foreground text-right">
                {limitMessage}
              </p>
            )}
          </div>

          {recipes.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <h3 className="text-xl font-semibold mb-2">No recipes yet</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first recipe to get started
                </p>
                <div className="flex flex-col items-center gap-2">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button disabled={isDisabled}>
                        <PlusIcon className="mr-2 h-4 w-4" />
                        Create Recipe
                        <ChevronDownIcon className="ml-2 h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        onClick={handleCreateRecipe}
                        disabled={!canCreateRecipe}
                      >
                        Create Empty Recipe
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => setIsCreateDialogOpen(true)}
                        disabled={!canCreateRecipe}
                      >
                        Create Recipe with Form
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  {limitMessage && (
                    <p className="text-sm text-muted-foreground">
                      {limitMessage}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recipes.map((recipe: (typeof recipes)[0]) => (
                <Link
                  key={recipe._id}
                  to="/recipes/$recipeId"
                  params={{ recipeId: recipe._id }}
                  search={{ tab: 'about' }}
                >
                  <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer overflow-hidden">
                    <div className="aspect-video w-full overflow-hidden bg-muted">
                      {imageUrls.get(recipe._id) ? (
                        <img
                          src={imageUrls.get(recipe._id)!}
                          alt={recipe.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-muted-foreground">
                          <img
                            src="/soup.svg"
                            alt="Default recipe image"
                            className="h-16 w-16"
                          />
                        </div>
                      )}
                    </div>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="line-clamp-2 leading-tight">
                          {recipe.title}
                        </CardTitle>
                        <Badge
                          variant={
                            recipe.visibility === 'public'
                              ? 'default'
                              : recipe.visibility === 'shared'
                                ? 'secondary'
                                : 'outline'
                          }
                        >
                          {recipe.visibility}
                        </Badge>
                      </div>
                      {recipe.description && (
                        <CardDescription className="line-clamp-2 leading-snug">
                          {recipe.description}
                        </CardDescription>
                      )}
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground">
                        Updated{' '}
                        {new Date(recipe.updatedAt).toLocaleDateString()}
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
        <CreateRecipeDialog
          open={isCreateDialogOpen}
          onOpenChange={setIsCreateDialogOpen}
        />
      </main>
    </Authenticated>
  );
}
