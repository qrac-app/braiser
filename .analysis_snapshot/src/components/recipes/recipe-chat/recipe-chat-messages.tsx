import { AlertCircleIcon, Loader2Icon, RefreshCwIcon } from 'lucide-react';
import type { RecipeChatMessage } from './recipe-chat-hooks';
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from '~/components/ai-elements/conversation';
import { Message, MessageContent } from '~/components/ai-elements/message';
import { Response } from '~/components/ai-elements/response';
import { Button } from '~/components/ui/button';
import { getErrorMessage, isTransientError } from '~/lib/error-utils';

interface RecipeChatMessagesProps {
  messages: Array<RecipeChatMessage>;
  isSubmitting: boolean;
  shouldShowLoadingIndicator: boolean;
  sourceUrl?: string;
  onRetry?: () => void;
  lastFailedMessage?: { text?: string; files?: Array<{ url: string }> } | null;
}

export function RecipeChatMessages({
  messages,
  isSubmitting,
  shouldShowLoadingIndicator,
  sourceUrl,
  onRetry,
  lastFailedMessage,
}: RecipeChatMessagesProps) {
  return (
    <Conversation className="flex-1">
      <ConversationContent>
        {messages.length === 0 ? (
          <ConversationEmptyState
            title="Start building your recipe"
            description="Tell me what recipe you'd like to create or how you'd like to modify this recipe"
          />
        ) : (
          <>
            {messages
              .filter((message) => message.role !== 'system')
              .map((message, index) => {
                // Filter out recipeId system notes and scraped content from user messages
                let displayText = message.text || '';
                if (message.role === 'user') {
                  // Check if this is a scrape message (contains scraped content markers)
                  if (
                    displayText.includes('[SCRAPED CONTENT') ||
                    displayText.includes('SCRAPED CONTENT - DO NOT DISPLAY')
                  ) {
                    // Replace entire message with simple scrape message
                    // Format URL as markdown link for proper styling and visibility
                    displayText = sourceUrl
                      ? `Generated recipe from content scraped at [${sourceUrl}](${sourceUrl})`
                      : 'Generated recipe from scraped content';
                  } else {
                    // Remove Recipe ID prefix if present
                    if (displayText.includes('[Recipe ID:')) {
                      const recipeIdMatch = displayText.match(
                        /\[Recipe ID: [^\]]+\]\n\n/,
                      );
                      if (recipeIdMatch) {
                        displayText = displayText.replace(recipeIdMatch[0], '');
                      }
                    }
                    // Remove any remaining scraped content markers
                    displayText = displayText.replace(
                      /\[SCRAPED CONTENT[^\]]*\][\s\S]*?\[END SCRAPED CONTENT\]/g,
                      '',
                    );
                  }
                }

                // For assistant messages: check for errors and handle empty responses
                let isError = false;
                let errorMessage: string | null = null;
                let isTransient = false;
                let canRetry = false;

                if (message.role === 'assistant') {
                  // Check for error indicators in the message
                  const messageAny = message as any;
                  const finishReason = messageAny.finishReason;
                  const errorField = messageAny.error;

                  // Check if message finished with an error
                  if (finishReason === 'error' || errorField) {
                    isError = true;
                    const errorText = errorField || 'Unknown error occurred';
                    errorMessage = getErrorMessage(errorText);
                    isTransient = isTransientError(errorText);
                    // Can retry if it's a transient error and we have a failed message
                    canRetry = isTransient && !!lastFailedMessage && !!onRetry;
                  } else if (!displayText.trim()) {
                    // Empty message that's not currently submitting = likely an error
                    if (isSubmitting) {
                      displayText = '...';
                    } else {
                      isError = true;
                      errorMessage = getErrorMessage(
                        'Failed to generate response',
                      );
                      // For empty messages, check if we can retry
                      canRetry = !!lastFailedMessage && !!onRetry;
                    }
                  }
                }

                // Use error message if available
                if (isError && errorMessage) {
                  displayText = errorMessage;
                }

                // Ensure URLs in assistant messages are formatted as markdown links for visibility
                // This helps with URLs that might not be auto-detected or styled properly
                if (message.role === 'assistant' && displayText) {
                  // Match URLs that aren't already markdown links
                  const urlRegex = /(https?:\/\/[^\s)]+)/g;
                  displayText = displayText.replace(urlRegex, (url) => {
                    // Check if it's already a markdown link
                    if (
                      displayText.includes(`[${url}](${url})`) ||
                      displayText.includes(`(${url})`)
                    ) {
                      return url;
                    }
                    // Format as markdown link
                    return `[${url}](${url})`;
                  });
                }

                return (
                  <Message
                    key={message.id || `msg-${index}`}
                    from={message.role === 'user' ? 'user' : 'assistant'}
                  >
                    <MessageContent>
                      {isError ? (
                        <div className="flex flex-col gap-2 rounded-md bg-yellow-50 dark:bg-yellow-950/30 border border-yellow-200 dark:border-yellow-800 p-3">
                          <div className="flex items-start gap-2">
                            <AlertCircleIcon className="h-4 w-4 text-yellow-600 dark:text-yellow-400 mt-0.5 shrink-0" />
                            <Response className="text-yellow-800 dark:text-yellow-200 [&_a]:text-yellow-700 dark:[&_a]:text-yellow-300 [&_a]:underline [&_a:hover]:text-yellow-800 dark:[&_a:hover]:text-yellow-200">
                              {displayText}
                            </Response>
                          </div>
                          {canRetry && (
                            <div className="flex justify-end ml-6">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={onRetry}
                                disabled={isSubmitting}
                                className="text-yellow-800 dark:text-yellow-200 border-yellow-300 dark:border-yellow-700 hover:bg-yellow-100 dark:hover:bg-yellow-900/50"
                              >
                                <RefreshCwIcon className="h-3 w-3 mr-1.5" />
                                Retry
                              </Button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <Response className="[&_a]:text-blue-500 [&_a]:underline [&_a:hover]:text-blue-600 dark:[&_a]:text-blue-400 dark:[&_a:hover]:text-blue-300">
                          {displayText}
                        </Response>
                      )}
                    </MessageContent>
                  </Message>
                );
              })}
            {/* Show loading indicator when assistant is processing but hasn't responded yet */}
            {shouldShowLoadingIndicator && (
              <Message from="assistant">
                <MessageContent>
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Loader2Icon className="h-4 w-4 animate-spin" />
                    <span className="text-sm">Thinking...</span>
                  </div>
                </MessageContent>
              </Message>
            )}
          </>
        )}
      </ConversationContent>
    </Conversation>
  );
}
