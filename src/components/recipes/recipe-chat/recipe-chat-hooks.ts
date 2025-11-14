import { useAction, useMutation, useQuery } from 'convex/react';
import { useEffect, useMemo, useState } from 'react';
import { useUIMessages } from '@convex-dev/agent/react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import type { Id } from '@convex/_generated/dataModel';
import { getErrorMessage } from '~/lib/error-utils';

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
  const [lastFailedMessage, setLastFailedMessage] = useState<{
    text?: string;
    files?: Array<{ url: string }>;
  } | null>(null);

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
    { initialNumItems: 50, stream: true }, // Increased from 10 to 50 to show more message history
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
    // Start with a copy of results to avoid mutating the original
    const messages = [...results];

    // Debug: Log message count and roles to help diagnose missing messages
    // if (process.env.NODE_ENV === 'development' && messages.length > 0) {
    //   console.log('[RecipeChat] Messages from backend:', {
    //     count: messages.length,
    //     roles: messages.map((m) => m.role),
    //     hasUserMessages: messages.some((m) => m.role === 'user'),
    //     messageIds: messages.map(
    //       (m) => (m as any).id ?? (m as any)._id ?? 'no-id',
    //     ),
    //   });
    // }

    // Deduplicate messages by id and content (handle cases where same message appears twice)
    const seenIds = new Set<string>();
    const seenContent = new Set<string>(); // Also track by content for messages without IDs
    const deduplicated: typeof messages = [];
    for (const msg of messages) {
      const msgId = (msg as any).id ?? (msg as any)._id ?? '';
      const msgText = (msg.text || '').trim();
      const contentKey = `${msg.role}:${msgText}`;

      // Check for duplicate by ID
      if (msgId && seenIds.has(msgId)) {
        if (process.env.NODE_ENV === 'development') {
          console.log('[RecipeChat] Skipping duplicate message by ID:', msgId);
        }
        continue;
      }

      // Check for duplicate by content (for messages without IDs or with same content)
      if (msgText && seenContent.has(contentKey)) {
        if (process.env.NODE_ENV === 'development') {
          console.log(
            '[RecipeChat] Skipping duplicate message by content:',
            contentKey,
          );
        }
        continue;
      }

      if (msgId) {
        seenIds.add(msgId);
      }
      if (msgText) {
        seenContent.add(contentKey);
      }
      deduplicated.push(msg);
    }
    // Use deduplicated messages for rest of processing
    const uniqueMessages = deduplicated;

    // Add optimistic user message if it doesn't exist in results
    if (optimisticUserMessage) {
      const hasMatchingMessage = uniqueMessages.some((msg) => {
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
        uniqueMessages.push({
          id: 'optimistic-user',
          role: 'user',
          text: optimisticUserMessage,
          // Use current time for optimistic message to ensure it sorts correctly
          _creationTime: Date.now(),
        } as any);
      }
    }

    // Sort messages by creation time to ensure correct order
    // This handles cases where messages might arrive out of order due to async timing
    // listUIMessages may return messages in descending order, so we sort ascending
    const sorted = uniqueMessages.sort((a, b) => {
      // Try to get timestamp from various possible locations
      const getTimestamp = (msg: any): number | null => {
        // Check top-level fields first
        if (msg._creationTime && typeof msg._creationTime === 'number') {
          return msg._creationTime;
        }
        if (msg.createdAt && typeof msg.createdAt === 'number') {
          return msg.createdAt;
        }
        // Check nested in message object
        if (
          msg.message?._creationTime &&
          typeof msg.message._creationTime === 'number'
        ) {
          return msg.message._creationTime;
        }
        // Check if there's a timestamp in content array
        if (Array.isArray(msg.content)) {
          const textContent = msg.content.find((c: any) => c.type === 'text');
          if (textContent?._creationTime) {
            return textContent._creationTime;
          }
        }
        return null;
      };

      const timeA = getTimestamp(a);
      const timeB = getTimestamp(b);

      // If both have timestamps, sort by time (ascending - oldest first)
      if (timeA !== null && timeB !== null) {
        if (timeA === timeB) {
          // If times are equal, use id as tiebreaker
          const idA = (a as any).id ?? (a as any)._id ?? '';
          const idB = (b as any).id ?? (b as any)._id ?? '';
          return idA.localeCompare(idB);
        }
        return timeA - timeB;
      }

      // If only one has a timestamp, prioritize the one with timestamp
      // (messages with timestamps are real, messages without might be optimistic/placeholder)
      if (timeA !== null) return -1; // a comes first
      if (timeB !== null) return 1; // b comes first

      // If neither has a timestamp, use id as fallback
      // This shouldn't happen for real messages from the backend, but handles edge cases
      const idA = (a as any).id ?? (a as any)._id ?? '';
      const idB = (b as any).id ?? (b as any)._id ?? '';
      return idA.localeCompare(idB);
    });

    return sorted;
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
      // Check if we have a threadId, or if there's an existing thread we should use
      let currentThreadId = threadId;
      if (!currentThreadId && recipeThreads && recipeThreads.length > 0) {
        // Use the most recent thread if one exists
        currentThreadId = recipeThreads[0].threadId;
        setThreadId(currentThreadId);
      }

      if (!currentThreadId) {
        // Create new thread with recipe context
        const result = await createRecipeThread({
          recipeId,
          prompt: userMessage,
        });
        setThreadId(result.threadId);
      } else {
        // Send message to existing thread with recipe context
        await sendRecipeMessage({
          threadId: currentThreadId,
          recipeId,
          prompt: userMessage,
        });
      }
    } catch (error) {
      // Log detailed error for debugging
      const errorMessage = getErrorMessage(
        error instanceof Error ? error : String(error),
      );
      console.error('Error sending message:', {
        error: error instanceof Error ? error.message : String(error),
        userFriendlyMessage: errorMessage,
        stack: error instanceof Error ? error.stack : undefined,
      });
      // Store the failed message for potential retry
      setLastFailedMessage(message);
      // Clear optimistic message on error
      // The error will be reflected in the message object if the backend
      // creates a message with an error, which will be displayed by the
      // message component
      setOptimisticUserMessage(null);
      // Show toast notification
      toast.error('Failed to send message', {
        description: errorMessage,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetry = async () => {
    if (!lastFailedMessage || isSubmitting) return;
    // Create a synthetic event for handleSubmit
    const syntheticEvent = {
      preventDefault: () => {},
    } as React.FormEvent;
    await handleSubmit(lastFailedMessage, syntheticEvent);
  };

  // Clear lastFailedMessage when a new message is successfully sent
  useEffect(() => {
    if (!isSubmitting && displayMessages.length > 0) {
      const lastMessage = displayMessages[displayMessages.length - 1];
      // If the last message is from assistant and has content, clear failed message
      if (
        lastMessage.role === 'assistant' &&
        lastMessage.text &&
        lastMessage.text.trim() &&
        !lastMessage.text.includes('⚠️')
      ) {
        setLastFailedMessage(null);
      }
    }
  }, [displayMessages, isSubmitting]);

  return {
    displayMessages,
    isSubmitting,
    isAssistantMessageComplete,
    shouldShowLoadingIndicator,
    handleSubmit,
    handleRetry,
    lastFailedMessage,
    threadId, // Export threadId so it can be used to filter proposals
  };
}

export function useRecipeChatProposals(
  recipeId: Id<'recipes'>,
  threadId: string | null,
) {
  const [isProcessingProposals, setIsProcessingProposals] = useState(false);

  const applyProposal = useMutation(api.proposals.applyProposal);
  const rejectProposal = useMutation(api.proposals.rejectProposal);

  // Get pending proposals for this recipe
  const allPendingProposals = useQuery(api.proposals.listProposals, {
    recipeId,
    status: 'pending',
  });

  // Filter proposals by threadId - only show proposals from the current thread
  const pendingProposals = useMemo(() => {
    if (!allPendingProposals || !threadId) return undefined;
    return allPendingProposals.filter((p) => p.threadId === threadId);
  }, [allPendingProposals, threadId]);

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
      toast.error('Failed to accept all proposals', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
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
      toast.error('Failed to reject all proposals', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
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
