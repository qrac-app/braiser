import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { Authenticated, useMutation, useQuery } from 'convex/react';
import { useState } from 'react';
import { PlusIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import { authClient } from '~/lib/auth-client';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';

export const Route = createFileRoute('/_authenticated/dashboard')({
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();
  const [isCreating, setIsCreating] = useState(false);

  const recipes = useQuery(api.recipes.listRecipes, {});
  const createRecipe = useMutation(api.recipes.createRecipe);

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
      navigate({ to: '/' });
    } catch (error) {
      console.error('Sign out failed:', error);
    }
  };

  const handleCreateRecipe = async () => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const result = await createRecipe({
        title: 'New Recipe',
        ingredients: [],
        steps: [],
      });
      navigate({ to: `/recipes/${result.recipeId}` });
    } catch (error) {
      console.error('Failed to create recipe:', error);
      setIsCreating(false);
    }
  };

  return (
    <Authenticated>
      <main className="min-h-screen p-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <h1 className="text-5xl font-bold mb-2">braiser</h1>
              <p className="text-gray-600 dark:text-gray-400">
                Your AI-powered recipe companion
              </p>
            </div>
            <div className="flex gap-4">
              <Button onClick={handleCreateRecipe} disabled={isCreating}>
                <PlusIcon className="mr-2 h-4 w-4" />
                Create Recipe
              </Button>
              <Button variant="outline" onClick={handleSignOut}>
                Sign out
              </Button>
            </div>
          </div>

          {recipes === undefined ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground">Loading recipes...</p>
            </div>
          ) : recipes.length === 0 ? (
            <Card className="text-center py-12">
              <CardContent>
                <h3 className="text-xl font-semibold mb-2">No recipes yet</h3>
                <p className="text-muted-foreground mb-4">
                  Create your first recipe to get started
                </p>
                <Button onClick={handleCreateRecipe} disabled={isCreating}>
                  <PlusIcon className="mr-2 h-4 w-4" />
                  Create Recipe
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {recipes.map((recipe: (typeof recipes)[0]) => (
                <Link
                  key={recipe._id}
                  to="/recipes/$recipeId"
                  params={{ recipeId: recipe._id }}
                >
                  <Card className="h-full hover:shadow-lg transition-shadow cursor-pointer">
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <CardTitle className="line-clamp-2">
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
                        <CardDescription className="line-clamp-2">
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
      </main>
    </Authenticated>
  );
}
