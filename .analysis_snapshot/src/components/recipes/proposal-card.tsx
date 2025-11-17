'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { CheckIcon, XIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import { getErrorMessage } from '~/lib/error-utils';

interface ProposalCardProps {
  proposalId: Id<'proposals'>;
}

export function ProposalCard({ proposalId }: ProposalCardProps) {
  const proposal = useQuery(api.proposals.getProposal, { proposalId });
  const applyProposal = useMutation(api.proposals.applyProposal);
  const rejectProposal = useMutation(api.proposals.rejectProposal);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!proposal) {
    return null;
  }

  const handleAccept = async () => {
    if (isProcessing) return;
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

  const handleReject = async () => {
    if (isProcessing) return;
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

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <CardTitle className="text-sm">{proposal.description}</CardTitle>
          <Badge variant={categoryColors[proposal.category]}>
            {proposal.category}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={handleAccept}
            disabled={isProcessing || proposal.status !== 'pending'}
            className="flex-1"
          >
            <CheckIcon className="mr-1 h-3 w-3" />
            Accept
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleReject}
            disabled={isProcessing || proposal.status !== 'pending'}
            className="flex-1"
          >
            <XIcon className="mr-1 h-3 w-3" />
            Reject
          </Button>
        </div>
        {proposal.status !== 'pending' && (
          <p className="text-xs text-muted-foreground mt-2">
            Status: {proposal.status}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
