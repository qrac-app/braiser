'use client';

import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import {
  useRecipeChatMessages,
  useRecipeChatProposals,
} from './recipe-chat-hooks';
import { RecipeChatHeader } from './recipe-chat-header';
import { RecipeChatMessages } from './recipe-chat-messages';
import { RecipeChatProposals } from './recipe-chat-proposals';
import { RecipeChatInput } from './recipe-chat-input';
import type { Id } from '@convex/_generated/dataModel';
import { cn } from '~/lib/utils';

interface RecipeChatProps {
  recipeId: Id<'recipes'>;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
  isVisible?: boolean;
  onHide?: () => void;
}

export function RecipeChat({
  recipeId,
  onTabChange,
  isVisible = true,
  onHide,
}: RecipeChatProps) {
  const {
    displayMessages,
    isSubmitting,
    isAssistantMessageComplete,
    shouldShowLoadingIndicator,
    handleSubmit,
  } = useRecipeChatMessages(recipeId);

  const {
    pendingProposals,
    proposalCounts,
    isProcessingProposals,
    handleAcceptAll,
    handleRejectAll,
  } = useRecipeChatProposals(recipeId);

  // Get recipe to access sourceUrl for displaying scrape messages
  const recipe = useQuery(api.recipes.getRecipe, {
    recipeId,
  });

  const handleClear = () => {
    // Placeholder - will clear conversation history
    console.log('Clear conversation history');
  };

  // Map proposal section keys to actual tab IDs
  const sectionToTabMap: Record<string, string> = {
    steps: 'instructions',
    metadata: 'about',
  };

  const handleSectionClick = (section: string) => {
    if (onTabChange) {
      const tabId = sectionToTabMap[section] ?? (section || 'instructions');
      onTabChange(tabId);
    }
  };

  return (
    <div
      className={cn(
        'flex flex-col h-full border-l bg-background transition-opacity duration-300',
        !isVisible && 'opacity-0',
      )}
    >
      <RecipeChatHeader
        recipeId={recipeId}
        onHide={onHide}
        onClear={handleClear}
      />

      <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
        <RecipeChatMessages
          messages={displayMessages}
          isSubmitting={isSubmitting}
          shouldShowLoadingIndicator={shouldShowLoadingIndicator}
          sourceUrl={recipe?.sourceUrl}
        />

        {pendingProposals &&
          pendingProposals.length > 0 &&
          isAssistantMessageComplete && (
            <RecipeChatProposals
              proposalCounts={proposalCounts}
              isProcessingProposals={isProcessingProposals}
              onSectionClick={handleSectionClick}
              onAcceptAll={handleAcceptAll}
              onRejectAll={handleRejectAll}
            />
          )}

        <RecipeChatInput onSubmit={handleSubmit} isSubmitting={isSubmitting} />
      </div>
    </div>
  );
}
