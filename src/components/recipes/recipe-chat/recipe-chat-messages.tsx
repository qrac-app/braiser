import { Loader2Icon } from 'lucide-react';
import type { RecipeChatMessage } from './recipe-chat-hooks';
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from '~/components/ai-elements/conversation';
import { Message, MessageContent } from '~/components/ai-elements/message';
import { Response } from '~/components/ai-elements/response';

interface RecipeChatMessagesProps {
  messages: Array<RecipeChatMessage>;
  isSubmitting: boolean;
  shouldShowLoadingIndicator: boolean;
  sourceUrl?: string;
}

export function RecipeChatMessages({
  messages,
  isSubmitting,
  shouldShowLoadingIndicator,
  sourceUrl,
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

                // For assistant messages: show placeholder if empty but we're submitting
                // (indicating it might still be streaming), otherwise show empty state
                if (message.role === 'assistant' && !displayText.trim()) {
                  // If we're currently submitting, show a loading placeholder
                  // Otherwise, the message might have failed - but still show it
                  // so the user knows something went wrong
                  if (isSubmitting) {
                    displayText = '...';
                  } else {
                    // Show a message indicating the response is empty
                    // This shouldn't happen if the agent follows instructions,
                    // but if it does, we want to show something
                    displayText = '(No response generated)';
                  }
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
                      <Response className="[&_a]:text-blue-500 [&_a]:underline [&_a:hover]:text-blue-600 dark:[&_a]:text-blue-400 dark:[&_a:hover]:text-blue-300">
                        {displayText}
                      </Response>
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
