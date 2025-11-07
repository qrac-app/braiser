import { useState } from 'react';
import { XCircleIcon } from 'lucide-react';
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
  onHide?: () => void;
  onClear?: () => void;
}

export function RecipeChatHeader({ onHide, onClear }: RecipeChatHeaderProps) {
  const [isScrapeDialogOpen, setIsScrapeDialogOpen] = useState(false);
  const [scrapeUrl, setScrapeUrl] = useState('');

  const handleScrapeSubmit = () => {
    // Placeholder - will handle URL scraping
    console.log('Scrape URL:', scrapeUrl);
    setIsScrapeDialogOpen(false);
    setScrapeUrl('');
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
        <Dialog open={isScrapeDialogOpen} onOpenChange={setIsScrapeDialogOpen}>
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
                  onChange={(e) => setScrapeUrl(e.target.value)}
                  placeholder="https://example.com/recipe"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsScrapeDialogOpen(false);
                    setScrapeUrl('');
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={handleScrapeSubmit}>Scrape</Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
