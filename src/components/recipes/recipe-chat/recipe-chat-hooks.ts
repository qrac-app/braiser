import { useAction, useMutation, useQuery } from 'convex/react';
import { useEffect, useMemo, useState } from 'react';
import { useUIMessages } from '@convex-dev/agent/react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';

// Extract message type from useUIMessages hook return type
// This uses TypeScript's type inference to get the actual type returned by the hook
type UseUIMessagesResult = ReturnType<
  typeof useUIMessages<typeof api.recipeAgent.getRecipeThreadMessages>
>;
export type RecipeChatMessage = NonNullable<
  UseUIMessagesResult['results']
>[number];

export function useRecipeChatMessages(recipeId: Id<'recipes'>) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [optimisticUserMessage, setOptimisticUserMessage] = useState<
    string | null
  >(null);

  const createRecipeThread = useAction(api.recipeAgent.createRecipeThread);
  const sendRecipeMessage = useAction(api.recipeAgent.sendRecipeMessage);

  // Get existing thread for this recipe
  const recipeThreads = useQuery(api.recipeThreads.getRecipeThreads, {
    recipeId,
  });

  // Initialize thread if one exists
  useEffect(() => {
    if (recipeThreads && recipeThreads.length > 0 && !threadId) {
      setThreadId(recipeThreads[0].threadId);
    }
  }, [recipeThreads, threadId]);

  // Load messages with streaming support
  const { results } = useUIMessages(
    api.recipeAgent.getRecipeThreadMessages,
    threadId
      ? {
          threadId,
        }
      : 'skip',
    { initialNumItems: 10, stream: true },
  );

  // Clean up optimistic message when it appears in backend results
  useEffect(() => {
    if (optimisticUserMessage && results.length > 0) {
      // Check if the optimistic message matches any user message in results
      const hasMatchingMessage = results.some((msg) => {
        if (msg.role !== 'user') return false;
        let msgText = msg.text || '';
        // Remove recipe ID prefix if present
        if (msgText.includes('[Recipe ID:')) {
          const recipeIdMatch = msgText.match(/\[Recipe ID: [^\]]+\]\n\n/);
          if (recipeIdMatch) {
            msgText = msgText.replace(recipeIdMatch[0], '');
          }
        }
        return msgText.trim() === optimisticUserMessage.trim();
      });
      if (hasMatchingMessage) {
        setOptimisticUserMessage(null);
      }
    }
  }, [results, optimisticUserMessage]);

  // Merge optimistic messages with backend results
  const displayMessages = useMemo(() => {
    const messages = [...results];

    // Add optimistic user message if it doesn't exist in results
    if (optimisticUserMessage) {
      const hasMatchingMessage = messages.some((msg) => {
        if (msg.role !== 'user') return false;
        let msgText = msg.text || '';
        if (msgText.includes('[Recipe ID:')) {
          const recipeIdMatch = msgText.match(/\[Recipe ID: [^\]]+\]\n\n/);
          if (recipeIdMatch) {
            msgText = msgText.replace(recipeIdMatch[0], '');
          }
        }
        return msgText.trim() === optimisticUserMessage.trim();
      });

      if (!hasMatchingMessage) {
        // Insert optimistic message at the end (most recent)
        messages.push({
          id: 'optimistic-user',
          role: 'user',
          text: optimisticUserMessage,
        } as any);
      }
    }

    return messages;
  }, [results, optimisticUserMessage]);

  // Check if assistant message is complete
  const isAssistantMessageComplete = useMemo(() => {
    if (displayMessages.length === 0) return false;

    // Find the last assistant message
    const lastAssistantMessage = [...displayMessages]
      .reverse()
      .find((msg) => msg.role === 'assistant');

    if (!lastAssistantMessage) return false;

    // Check if it has text content (not empty or just placeholder)
    const text = lastAssistantMessage.text || '';
    const hasContent =
      text.trim().length > 0 &&
      text.trim() !== '...' &&
      text.trim() !== '(No response generated)';

    // Also check if we're still submitting (which means response might be streaming)
    if (isSubmitting && !hasContent) return false;

    return hasContent;
  }, [displayMessages, isSubmitting]);

  // Check if we should show loading indicator
  const shouldShowLoadingIndicator = useMemo(() => {
    if (!isSubmitting || displayMessages.length === 0) return false;

    const lastMessage = displayMessages[displayMessages.length - 1];
    // Show loading if last message is from user, or if last assistant message is empty/placeholder
    return (
      lastMessage.role === 'user' ||
      (lastMessage.role === 'assistant' &&
        (!lastMessage.text.trim() ||
          lastMessage.text.trim() === '...' ||
          lastMessage.text.trim() === '(No response generated)'))
    );
  }, [isSubmitting, displayMessages]);

  const handleSubmit = async (
    message: { text?: string; files?: Array<{ url: string }> },
    e: React.FormEvent,
  ) => {
    e.preventDefault();
    const userMessage = message.text?.trim() || '';
    if (!userMessage || isSubmitting) return;

    // Store optimistic message immediately
    setOptimisticUserMessage(userMessage);
    setIsSubmitting(true);
    try {
      if (!threadId) {
        // Create new thread with recipe context
        const result = await createRecipeThread({
          recipeId,
          prompt: userMessage,
        });
        setThreadId(result.threadId);
      } else {
        // Send message to existing thread with recipe context
        await sendRecipeMessage({
          threadId,
          recipeId,
          prompt: userMessage,
        });
      }
    } catch (error) {
      console.error('Error sending message:', error);
      // Clear optimistic message on error
      setOptimisticUserMessage(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    displayMessages,
    isSubmitting,
    isAssistantMessageComplete,
    shouldShowLoadingIndicator,
    handleSubmit,
  };
}

export function useRecipeChatProposals(recipeId: Id<'recipes'>) {
  const [isProcessingProposals, setIsProcessingProposals] = useState(false);

  const applyProposal = useMutation(api.proposals.applyProposal);
  const rejectProposal = useMutation(api.proposals.rejectProposal);

  // Get pending proposals
  const pendingProposals = useQuery(api.proposals.listProposals, {
    recipeId,
    status: 'pending',
  });

  // Calculate proposal counts by section based on actual operations
  const proposalCounts = useMemo(
    () => ({
      ingredients:
        pendingProposals?.filter((p) =>
          p.operations.some((op) => op.target === 'ingredient'),
        ).length ?? 0,
      steps:
        pendingProposals?.filter((p) =>
          p.operations.some((op) => op.target === 'step'),
        ).length ?? 0,
      metadata:
        pendingProposals?.filter((p) =>
          p.operations.some((op) => op.target === 'metadata'),
        ).length ?? 0,
      notes:
        pendingProposals?.filter((p) =>
          p.operations.some((op) => op.target === 'note'),
        ).length ?? 0,
    }),
    [pendingProposals],
  );

  const handleAcceptAll = async () => {
    if (
      !pendingProposals ||
      pendingProposals.length === 0 ||
      isProcessingProposals
    )
      return;
    setIsProcessingProposals(true);
    try {
      for (const proposal of pendingProposals) {
        await applyProposal({ proposalId: proposal._id });
      }
    } catch (error) {
      console.error('Failed to accept all proposals:', error);
    } finally {
      setIsProcessingProposals(false);
    }
  };

  const handleRejectAll = async () => {
    if (
      !pendingProposals ||
      pendingProposals.length === 0 ||
      isProcessingProposals
    )
      return;
    setIsProcessingProposals(true);
    try {
      for (const proposal of pendingProposals) {
        await rejectProposal({ proposalId: proposal._id });
      }
    } catch (error) {
      console.error('Failed to reject all proposals:', error);
    } finally {
      setIsProcessingProposals(false);
    }
  };

  return {
    pendingProposals,
    proposalCounts,
    isProcessingProposals,
    handleAcceptAll,
    handleRejectAll,
  };
}
