'use client';

import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { DescriptionSection } from './description-section';
import { DetailsSection } from './details-section';
import { TagsInfoSection } from './tags-info-section';
import { PendingProposalsSummary } from './pending-proposals-summary';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Separator } from '~/components/ui/separator';
import { Card, CardContent } from '~/components/ui/card';

interface RecipeAboutProps {
  recipe: Doc<'recipes'>;
  currentVersion: Doc<'recipeVersions'> | null | undefined;
}

export function RecipeAbout({ recipe, currentVersion }: RecipeAboutProps) {
  const recipeId = recipe._id;
  const proposedState = useQuery(api.proposals.getProposedRecipeState, {
    recipeId,
  });

  // Get metadata diff if proposals exist
  const metadataDiffMap = proposedState
    ? new Map(
        proposedState.diffMetadata.metadata.map(
          (d: {
            field: string;
            type: string;
            proposalId: Id<'proposals'>;
            operationIndex: number;
          }) => [d.field, d],
        ),
      )
    : new Map();

  // Get proposal counts for ingredients and instructions
  const pendingProposals = useQuery(api.proposals.listProposals, {
    recipeId,
    status: 'pending',
  });

  const ingredientProposalCount =
    pendingProposals?.filter((p) =>
      p.operations.some((op) => op.target === 'ingredient'),
    ).length ?? 0;

  const instructionProposalCount =
    pendingProposals?.filter((p) =>
      p.operations.some((op) => op.target === 'step'),
    ).length ?? 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent>
          <div className="space-y-6">
            <DescriptionSection recipe={recipe} recipeId={recipeId} />
            <Separator />
            <DetailsSection
              recipeId={recipeId}
              currentVersion={currentVersion}
              proposedState={proposedState}
              metadataDiffMap={metadataDiffMap}
            />
            <Separator />
            <TagsInfoSection recipe={recipe} recipeId={recipeId} />
          </div>
        </CardContent>
      </Card>

      <PendingProposalsSummary
        ingredientProposalCount={ingredientProposalCount}
        instructionProposalCount={instructionProposalCount}
      />
    </div>
  );
}
