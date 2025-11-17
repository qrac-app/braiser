'use client';

import { useState } from 'react';
import { useMutation } from 'convex/react';
import { CheckIcon, XIcon } from 'lucide-react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { cn } from '~/lib/utils';
import { getErrorMessage } from '~/lib/error-utils';

interface OperationControlsProps {
  proposalId: Id<'proposals'>;
  operationIndex: number;
  isRejected?: boolean;
  className?: string;
}

export function OperationControls({
  proposalId,
  operationIndex,
  isRejected = false,
  className,
}: OperationControlsProps) {
  const [isProcessing, setIsProcessing] = useState(false);
  const applyProposalOperations = useMutation(
    api.proposals.applyProposalOperations,
  );
  const rejectProposalOperation = useMutation(
    api.proposals.rejectProposalOperation,
  );

  const handleAccept = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isProcessing || isRejected) return;
    setIsProcessing(true);
    try {
      await applyProposalOperations({
        proposalId,
        operationIndices: [operationIndex],
      });
    } catch (error) {
      console.error('Failed to apply operation:', error);
      toast.error('Failed to apply operation', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isProcessing || isRejected) return;
    setIsProcessing(true);
    try {
      await rejectProposalOperation({
        proposalId,
        operationIndex,
      });
    } catch (error) {
      console.error('Failed to reject operation:', error);
      toast.error('Failed to reject operation', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    } finally {
      setIsProcessing(false);
    }
  };

  if (isRejected) {
    return null;
  }

  return (
    <div
      className={cn(
        'flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity',
        className,
      )}
    >
      <Button
        size="sm"
        variant="ghost"
        className="h-6 w-6 p-0 text-green-600 hover:text-green-700 hover:bg-green-50 dark:text-green-400 dark:hover:text-green-300 dark:hover:bg-green-950"
        onClick={handleAccept}
        disabled={isProcessing}
        title="Accept this change"
      >
        <CheckIcon className="h-3 w-3" />
      </Button>
      <Button
        size="sm"
        variant="ghost"
        className="h-6 w-6 p-0 text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-300 dark:hover:bg-red-950"
        onClick={handleReject}
        disabled={isProcessing}
        title="Reject this change"
      >
        <XIcon className="h-3 w-3" />
      </Button>
    </div>
  );
}
