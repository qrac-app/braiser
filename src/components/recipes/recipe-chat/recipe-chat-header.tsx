import { XCircleIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';

interface RecipeChatHeaderProps {
  onHide?: () => void;
  onClear?: () => void;
}

export function RecipeChatHeader({ onHide, onClear }: RecipeChatHeaderProps) {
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
      </div>
    </div>
  );
}
