'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { CheckIcon, ChevronDownIcon, ChevronUpIcon, XIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '~/components/ui/collapsible';
import { getErrorMessage } from '~/lib/error-utils';

interface ProposalsSummaryProps {
  recipeId: Id<'recipes'>;
}

export function ProposalsSummary({ recipeId }: ProposalsSummaryProps) {
  const [isOpen, setIsOpen] = useState(true);
  const pendingProposals = useQuery(api.proposals.listProposals, {
    recipeId,
    status: 'pending',
  });

  if (!pendingProposals || pendingProposals.length === 0) {
    return null;
  }

  return (
    <Card>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm">
                Pending Proposals ({pendingProposals.length})
              </CardTitle>
              {isOpen ? (
                <ChevronUpIcon className="h-4 w-4" />
              ) : (
                <ChevronDownIcon className="h-4 w-4" />
              )}
            </div>
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="pt-0 space-y-3">
            {pendingProposals.map((proposal) => (
              <ProposalSummaryItem
                key={proposal._id}
                proposalId={proposal._id}
                description={proposal.description}
                category={proposal.category}
                createdAt={proposal.createdAt}
              />
            ))}
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}

interface ProposalSummaryItemProps {
  proposalId: Id<'proposals'>;
  description: string;
  category: 'ingredient' | 'step' | 'metadata' | 'note' | 'mixed';
  createdAt: number;
}

function ProposalSummaryItem({
  proposalId,
  description,
  category,
  createdAt,
}: ProposalSummaryItemProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const proposal = useQuery(api.proposals.getProposal, { proposalId });
  const applyProposal = useMutation(api.proposals.applyProposal);
  const rejectProposal = useMutation(api.proposals.rejectProposal);

  const handleAcceptAll = async () => {
    if (isProcessing || !proposal || proposal.status !== 'pending') return;
    setIsProcessing(true);
    try {
      await applyProposal({ proposalId });
    } catch (error) {
      console.error('Failed to apply proposal:', error);
      toast.error('Failed to apply proposal', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRejectAll = async () => {
    if (isProcessing || !proposal || proposal.status !== 'pending') return;
    setIsProcessing(true);
    try {
      await rejectProposal({ proposalId });
    } catch (error) {
      console.error('Failed to reject proposal:', error);
      toast.error('Failed to reject proposal', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const categoryColors: Record<
    'ingredient' | 'step' | 'metadata' | 'note' | 'mixed',
    'default' | 'secondary' | 'outline'
  > = {
    ingredient: 'default',
    step: 'secondary',
    metadata: 'outline',
    note: 'outline',
    mixed: 'default',
  };

  const isPending = proposal?.status === 'pending';
  const rejectedOpsCount = proposal?.rejectedOperations?.length || 0;
  const totalOpsCount = proposal?.operations.length || 0;
  const hasPartialRejection =
    rejectedOpsCount > 0 && rejectedOpsCount < totalOpsCount;

  return (
    <div className="border rounded-md p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{description}</p>
          <div className="flex items-center gap-2 mt-1">
            <Badge variant={categoryColors[category]} className="text-xs">
              {category}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {new Date(createdAt).toLocaleString()}
            </span>
            {hasPartialRejection && (
              <span className="text-xs text-yellow-600 dark:text-yellow-400">
                ({rejectedOpsCount} of {totalOpsCount} rejected)
              </span>
            )}
          </div>
        </div>
      </div>
      {isPending && (
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={handleAcceptAll}
            disabled={isProcessing}
            className="flex-1"
          >
            <CheckIcon className="mr-1 h-3 w-3" />
            Accept All
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRejectAll}
            disabled={isProcessing}
            className="flex-1"
          >
            <XIcon className="mr-1 h-3 w-3" />
            Reject All
          </Button>
        </div>
      )}
      {!isPending && (
        <p className="text-xs text-muted-foreground">
          Status: {proposal?.status}
        </p>
      )}
    </div>
  );
}
