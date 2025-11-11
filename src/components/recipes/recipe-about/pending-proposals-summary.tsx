'use client';

import { Badge } from '~/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';

interface PendingProposalsSummaryProps {
  ingredientProposalCount: number;
  instructionProposalCount: number;
}

export function PendingProposalsSummary({
  ingredientProposalCount,
  instructionProposalCount,
}: PendingProposalsSummaryProps) {
  if (ingredientProposalCount === 0 && instructionProposalCount === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Pending Proposals</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {ingredientProposalCount > 0 && (
            <div className="flex items-center justify-between p-3 rounded-md bg-muted/50">
              <div>
                <p className="font-medium">Ingredients</p>
                <p className="text-sm text-muted-foreground">
                  {ingredientProposalCount}{' '}
                  {ingredientProposalCount === 1 ? 'proposal' : 'proposals'}{' '}
                  pending
                </p>
              </div>
              <Badge variant="secondary">{ingredientProposalCount}</Badge>
            </div>
          )}
          {instructionProposalCount > 0 && (
            <div className="flex items-center justify-between p-3 rounded-md bg-muted/50">
              <div>
                <p className="font-medium">Instructions</p>
                <p className="text-sm text-muted-foreground">
                  {instructionProposalCount}{' '}
                  {instructionProposalCount === 1 ? 'proposal' : 'proposals'}{' '}
                  pending
                </p>
              </div>
              <Badge variant="secondary">{instructionProposalCount}</Badge>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
