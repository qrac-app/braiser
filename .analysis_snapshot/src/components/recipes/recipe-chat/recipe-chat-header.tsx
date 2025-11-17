import { Sparkles, XCircleIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';

interface RecipeChatHeaderProps {
  onHide?: () => void;
}

export function RecipeChatHeader({ onHide }: RecipeChatHeaderProps) {
  return (
    <div className="flex items-center justify-between p-3 border-b shrink-0">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4" />
        <span>Recipe Assistant</span>
      </div>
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
    </div>
  );
}
