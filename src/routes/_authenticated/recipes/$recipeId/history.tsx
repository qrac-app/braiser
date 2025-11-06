import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { Authenticated, useMutation, useQuery } from 'convex/react';
import { ArrowLeftIcon, RotateCcwIcon } from 'lucide-react';
import { useState } from 'react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';

export const Route = createFileRoute(
  '/_authenticated/recipes/$recipeId/history',
)({
  component: VersionHistory,
});

function VersionHistory() {
  const { recipeId } = Route.useParams();
  const navigate = useNavigate();
  const [selectedFrom, setSelectedFrom] = useState<string | null>(null);
  const [selectedTo, setSelectedTo] = useState<string | null>(null);

  const recipe = useQuery(api.recipes.getRecipe, {
    recipeId: recipeId as Id<'recipes'>,
  });
  const versions = useQuery(api.recipes.getVersionHistory, {
    recipeId: recipeId as Id<'recipes'>,
  });
  const diff = useQuery(
    api.versionHelpers.getVersionDiff,
    selectedFrom && selectedTo
      ? {
          fromVersionId: selectedFrom as Id<'recipeVersions'>,
          toVersionId: selectedTo as Id<'recipeVersions'>,
        }
      : 'skip',
  );
  const rollbackVersion = useMutation(api.proposals.rollbackVersion);

  const [isRollingBack, setIsRollingBack] = useState<string | null>(null);
  const [rollbackError, setRollbackError] = useState<string | null>(null);

  const handleRollback = async (targetVersionId: string) => {
    if (isRollingBack) return;
    setRollbackError(null);
    setIsRollingBack(targetVersionId);
    try {
      await rollbackVersion({
        recipeId: recipeId as Id<'recipes'>,
        targetVersionId: targetVersionId as Id<'recipeVersions'>,
      });
      navigate({ to: '/recipes/$recipeId', params: { recipeId } });
    } catch (error) {
      console.error('Failed to rollback:', error);
      const errorMessage =
        error instanceof Error
          ? `Failed to rollback version: ${error.message}. Please try again.`
          : 'Failed to rollback version. Please try again.';
      setRollbackError(errorMessage);
      setIsRollingBack(null);
    }
  };

  if (recipe === undefined || versions === undefined) {
    return (
      <Authenticated>
        <main className="min-h-screen p-8">
          <div className="max-w-6xl mx-auto">
            <div className="text-center py-12">
              <p className="text-muted-foreground">Loading history...</p>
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
              onClick={() => navigate({ to: `/recipes/${recipeId}` })}
              className="mb-4"
            >
              <ArrowLeftIcon className="mr-2 h-4 w-4" />
              Back to Recipe
            </Button>
            <h1 className="text-4xl font-bold mb-2">Version History</h1>
            <p className="text-muted-foreground">
              View and compare versions of {recipe.title}
            </p>
          </div>

          {/* Error Alert */}
          {rollbackError && (
            <Alert variant="destructive" className="mb-6">
              <AlertTitle>Rollback Failed</AlertTitle>
              <AlertDescription>{rollbackError}</AlertDescription>
            </Alert>
          )}

          {/* Version List */}
          <div className="space-y-4 mb-8">
            {versions.map((version: (typeof versions)[0]) => (
              <Card key={version._id}>
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div>
                      <CardTitle className="mb-1">
                        Version {version.versionNumber}
                      </CardTitle>
                      {version.changeDescription && (
                        <p className="text-sm text-muted-foreground">
                          {version.changeDescription}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Badge variant="outline">{version.changeType}</Badge>
                      {version._id !== recipe.currentVersionId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRollback(version._id)}
                          disabled={isRollingBack === version._id}
                        >
                          <RotateCcwIcon className="mr-1 h-3 w-3" />
                          Rollback
                        </Button>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-4 text-sm text-muted-foreground">
                    <span>{new Date(version.createdAt).toLocaleString()}</span>
                    <button
                      onClick={() => {
                        if (selectedFrom === version._id) {
                          setSelectedFrom(null);
                        } else if (selectedTo === version._id) {
                          setSelectedTo(null);
                        } else if (!selectedFrom) {
                          setSelectedFrom(version._id);
                        } else if (!selectedTo) {
                          setSelectedTo(version._id);
                        } else {
                          setSelectedFrom(version._id);
                          setSelectedTo(null);
                        }
                      }}
                      className="text-primary hover:underline"
                    >
                      {selectedFrom === version._id
                        ? 'From (click to clear)'
                        : selectedTo === version._id
                          ? 'To (click to clear)'
                          : !selectedFrom
                            ? 'Select as From'
                            : !selectedTo
                              ? 'Select as To'
                              : 'Select as From'}
                    </button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Diff View */}
          {diff && selectedFrom && selectedTo && (
            <Card>
              <CardHeader>
                <CardTitle>Changes</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-6">
                  {/* Ingredients Changes */}
                  {(diff.ingredients.added.length > 0 ||
                    diff.ingredients.modified.length > 0 ||
                    diff.ingredients.deleted.length > 0 ||
                    diff.ingredients.reordered.length > 0) && (
                    <div>
                      <h3 className="font-semibold mb-2">Ingredients</h3>
                      {diff.ingredients.added.length > 0 && (
                        <div className="mb-2">
                          <span className="text-green-600 dark:text-green-400 text-sm">
                            + Added:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.ingredients.added.map(
                              (ing: {
                                id: string;
                                name: string;
                                amount?: string;
                                unit?: string;
                                order: number;
                              }) => (
                                <li key={ing.id}>
                                  {ing.amount && `${ing.amount} `}
                                  {ing.unit && `${ing.unit} `}
                                  {ing.name}
                                </li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                      {diff.ingredients.modified.length > 0 && (
                        <div className="mb-2">
                          <span className="text-blue-600 dark:text-blue-400 text-sm">
                            ~ Modified:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.ingredients.modified.map(
                              (ing: {
                                id: string;
                                before: { name: string };
                                after: { name: string };
                              }) => (
                                <li key={ing.id}>
                                  {ing.before.name} → {ing.after.name}
                                </li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                      {diff.ingredients.deleted.length > 0 && (
                        <div className="mb-2">
                          <span className="text-red-600 dark:text-red-400 text-sm">
                            - Deleted:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.ingredients.deleted.map(
                              (ing: { id: string; name: string }) => (
                                <li key={ing.id}>{ing.name}</li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Steps Changes */}
                  {(diff.steps.added.length > 0 ||
                    diff.steps.modified.length > 0 ||
                    diff.steps.deleted.length > 0 ||
                    diff.steps.reordered.length > 0) && (
                    <div>
                      <h3 className="font-semibold mb-2">Steps</h3>
                      {diff.steps.added.length > 0 && (
                        <div className="mb-2">
                          <span className="text-green-600 dark:text-green-400 text-sm">
                            + Added:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.steps.added.map(
                              (step: { id: string; content: string }) => (
                                <li key={step.id}>{step.content}</li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                      {diff.steps.modified.length > 0 && (
                        <div className="mb-2">
                          <span className="text-blue-600 dark:text-blue-400 text-sm">
                            ~ Modified:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.steps.modified.map(
                              (step: {
                                id: string;
                                before: { content: string };
                                after: { content: string };
                              }) => (
                                <li key={step.id}>
                                  Before: {step.before.content} → After:{' '}
                                  {step.after.content}
                                </li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                      {diff.steps.deleted.length > 0 && (
                        <div className="mb-2">
                          <span className="text-red-600 dark:text-red-400 text-sm">
                            - Deleted:
                          </span>
                          <ul className="list-disc list-inside ml-4 text-sm">
                            {diff.steps.deleted.map(
                              (step: { id: string; content: string }) => (
                                <li key={step.id}>{step.content}</li>
                              ),
                            )}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Notes Changes */}
                  {diff.notes?.changed && (
                    <div>
                      <h3 className="font-semibold mb-2">Notes</h3>
                      <div className="text-sm">
                        <p className="text-muted-foreground mb-1">Before:</p>
                        <p className="bg-muted p-2 rounded mb-2">
                          {diff.notes.before || '(empty)'}
                        </p>
                        <p className="text-muted-foreground mb-1">After:</p>
                        <p className="bg-muted p-2 rounded">
                          {diff.notes.after || '(empty)'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Metadata Changes */}
                  {diff.metadata?.changed && (
                    <div>
                      <h3 className="font-semibold mb-2">Metadata</h3>
                      <div className="text-sm">
                        <p className="text-muted-foreground">
                          Metadata was updated
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </Authenticated>
  );
}
