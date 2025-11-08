import { useState } from 'react';
import { XCircleIcon } from 'lucide-react';
import { useAction, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';

interface RecipeChatHeaderProps {
  recipeId: Id<'recipes'>;
  onHide?: () => void;
  onClear?: () => void;
}

export function RecipeChatHeader({
  recipeId,
  onHide,
  onClear,
}: RecipeChatHeaderProps) {
  const [isScrapeDialogOpen, setIsScrapeDialogOpen] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState('');
  const [isScraping, setIsScraping] = useState(false);
  const [scrapeError, setScrapeError] = useState<string | null>(null);

  const currentVersion = useQuery(api.recipes.getCurrentVersion, {
    recipeId,
  });

  const scrapeRecipeFromUrl = useAction(api.recipeAgent.scrapeRecipeFromUrl);

  // Check if recipe is new (has no ingredients or steps)
  const isNewRecipe =
    (currentVersion?.ingredients.length ?? 0) === 0 &&
    (currentVersion?.steps.length ?? 0) === 0;

  const handleScrapeSubmit = async () => {
    if (!scrapeUrl.trim() || isScraping) return;

    setIsScraping(true);
    setScrapeError(null);

    try {
      await scrapeRecipeFromUrl({
        recipeId,
        url: scrapeUrl.trim(),
      });
      setIsScrapeDialogOpen(false);
      setScrapeUrl('');
    } catch (error) {
      setScrapeError(
        error instanceof Error
          ? error.message
          : 'Failed to scrape recipe from URL',
      );
    } finally {
      setIsScraping(false);
    }
  };

  return (
    <div className="flex items-center justify-between p-3 border-b shrink-0">
      <div className="flex items-center gap-2">
        {onHide && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onHide}
            className="h-8 w-8 p-0"
          >
            <XCircleIcon className="h-4 w-4" />
          </Button>
        )}
        {onClear && (
          <Button variant="ghost" size="sm" onClick={onClear} className="h-8">
            Clear
          </Button>
        )}
        {isNewRecipe && (
          <Dialog
            open={isScrapeDialogOpen}
            onOpenChange={setIsScrapeDialogOpen}
          >
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className="h-8">
                Scrape
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Scrape Recipe from URL</DialogTitle>
                <DialogDescription>
                  Enter a URL to scrape recipe content from
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="url">URL</Label>
                  <Input
                    id="url"
                    value={scrapeUrl}
                    onChange={(e) => {
                      setScrapeUrl(e.target.value);
                      setScrapeError(null);
                    }}
                    placeholder="https://example.com/recipe"
                    disabled={isScraping}
                  />
                </div>
                {scrapeError && (
                  <div className="text-sm text-destructive">{scrapeError}</div>
                )}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setIsScrapeDialogOpen(false);
                      setScrapeUrl('');
                      setScrapeError(null);
                    }}
                    disabled={isScraping}
                  >
                    Cancel
                  </Button>
                  <Button onClick={handleScrapeSubmit} disabled={isScraping}>
                    {isScraping ? 'Scraping...' : 'Scrape'}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
