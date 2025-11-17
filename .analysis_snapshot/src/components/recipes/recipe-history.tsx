import { useMutation, useQuery } from 'convex/react';
import { RotateCcwIcon } from 'lucide-react';
import { useState } from 'react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { getErrorMessage } from '~/lib/error-utils';

interface RecipeHistoryProps {
  recipeId: Id<'recipes'>;
}

export function RecipeHistory({ recipeId }: RecipeHistoryProps) {
  const [selectedFrom, setSelectedFrom] = useState<string | null>(null);
  const [selectedTo, setSelectedTo] = useState<string | null>(null);

  const recipe = useQuery(api.recipes.getRecipe, {
    recipeId,
  });
  const versions = useQuery(api.recipes.getVersionHistory, {
    recipeId,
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
        recipeId,
        targetVersionId: targetVersionId as Id<'recipeVersions'>,
      });
      // Refresh the page to show updated recipe
      window.location.reload();
    } catch (error) {
      console.error('Failed to rollback:', error);
      const errorMessage =
        error instanceof Error
          ? `Failed to rollback version: ${error.message}. Please try again.`
          : 'Failed to rollback version. Please try again.';
      setRollbackError(errorMessage);
      toast.error('Failed to rollback version', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
      setIsRollingBack(null);
    }
  };

  if (recipe === undefined || versions === undefined) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">Loading history...</p>
        </CardContent>
      </Card>
    );
  }

  if (recipe === null) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">Recipe not found</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Error Alert */}
      {rollbackError && (
        <Alert variant="destructive">
          <AlertTitle>Rollback Failed</AlertTitle>
          <AlertDescription>{rollbackError}</AlertDescription>
        </Alert>
      )}

      {/* Version List */}
      {versions.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              No version history available yet.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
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
      )}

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
              {(diff.notes.added.length > 0 ||
                diff.notes.modified.length > 0 ||
                diff.notes.deleted.length > 0 ||
                diff.notes.reordered.length > 0) && (
                <div>
                  <h3 className="font-semibold mb-2">Notes</h3>
                  {diff.notes.added.length > 0 && (
                    <div className="mb-2">
                      <span className="text-green-600 dark:text-green-400 text-sm">
                        + Added:
                      </span>
                      <ul className="list-disc list-inside ml-4 text-sm">
                        {diff.notes.added.map(
                          (note: { id: string; content: string }) => (
                            <li key={note.id}>{note.content}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                  {diff.notes.modified.length > 0 && (
                    <div className="mb-2">
                      <span className="text-blue-600 dark:text-blue-400 text-sm">
                        ~ Modified:
                      </span>
                      <ul className="list-disc list-inside ml-4 text-sm">
                        {diff.notes.modified.map(
                          (note: {
                            id: string;
                            before: { content: string };
                            after: { content: string };
                          }) => (
                            <li key={note.id}>
                              Before: {note.before.content} → After:{' '}
                              {note.after.content}
                            </li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
                  {diff.notes.deleted.length > 0 && (
                    <div className="mb-2">
                      <span className="text-red-600 dark:text-red-400 text-sm">
                        - Deleted:
                      </span>
                      <ul className="list-disc list-inside ml-4 text-sm">
                        {diff.notes.deleted.map(
                          (note: { id: string; content: string }) => (
                            <li key={note.id}>{note.content}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  )}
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
  );
}
