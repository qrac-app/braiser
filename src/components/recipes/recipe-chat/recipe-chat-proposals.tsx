import { CheckIcon, XIcon } from 'lucide-react';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';

interface RecipeChatProposalsProps {
  proposalCounts: {
    ingredients: number;
    steps: number;
    metadata: number;
    notes: number;
  };
  isProcessingProposals: boolean;
  onSectionClick: (section: string) => void;
  onAcceptAll: () => void;
  onRejectAll: () => void;
}

export function RecipeChatProposals({
  proposalCounts,
  isProcessingProposals,
  onSectionClick,
  onAcceptAll,
  onRejectAll,
}: RecipeChatProposalsProps) {
  const hasProposals =
    proposalCounts.ingredients > 0 ||
    proposalCounts.steps > 0 ||
    proposalCounts.metadata > 0 ||
    proposalCounts.notes > 0;

  if (!hasProposals) return null;

  return (
    <div className="p-3 border-t space-y-2 shrink-0 bg-muted/50">
      <div className="flex flex-wrap gap-2">
        {proposalCounts.ingredients > 0 && (
          <Badge
            variant="secondary"
            className="cursor-pointer hover:bg-primary/20"
            onClick={() => onSectionClick('ingredients')}
          >
            Ingredients ({proposalCounts.ingredients})
          </Badge>
        )}
        {proposalCounts.steps > 0 && (
          <Badge
            variant="secondary"
            className="cursor-pointer hover:bg-primary/20"
            onClick={() => onSectionClick('instructions')}
          >
            Instructions ({proposalCounts.steps})
          </Badge>
        )}
        {proposalCounts.metadata > 0 && (
          <Badge
            variant="secondary"
            className="cursor-pointer hover:bg-primary/20"
            onClick={() => onSectionClick('metadata')}
          >
            Metadata ({proposalCounts.metadata})
          </Badge>
        )}
        {proposalCounts.notes > 0 && (
          <Badge
            variant="secondary"
            className="cursor-pointer hover:bg-primary/20"
            onClick={() => onSectionClick('notes')}
          >
            Notes ({proposalCounts.notes})
          </Badge>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={onAcceptAll}
          disabled={isProcessingProposals}
          className="flex-1"
        >
          <CheckIcon className="mr-1 h-3 w-3" />
          Accept All
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onRejectAll}
          disabled={isProcessingProposals}
          className="flex-1"
        >
          <XIcon className="mr-1 h-3 w-3" />
          Reject All
        </Button>
      </div>
    </div>
  );
}
