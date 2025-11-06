'use client';

import { useAction, useQuery } from 'convex/react';
import { useEffect, useState } from 'react';
import { useUIMessages } from '@convex-dev/agent/react';
import { api } from '@convex/_generated/api';
import type { Id } from '@convex/_generated/dataModel';
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
} from '~/components/ai-elements/conversation';
import { Message, MessageContent } from '~/components/ai-elements/message';
import { Response } from '~/components/ai-elements/response';
import {
  PromptInput,
  PromptInputSubmit,
  PromptInputTextarea,
} from '~/components/ai-elements/prompt-input';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';

interface RecipeChatProps {
  recipeId: Id<'recipes'>;
}

export function RecipeChat({ recipeId }: RecipeChatProps) {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const handleSubmit = async (
    message: { text?: string; files?: Array<{ url: string }> },
    e: React.FormEvent,
  ) => {
    e.preventDefault();
    const userMessage = message.text?.trim() || '';
    if (!userMessage || isSubmitting) return;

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
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <Card className="flex-1 flex flex-col min-h-0">
        <CardHeader className="border-b">
          <CardTitle>Chat with AI</CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col min-h-0 p-0">
          <Conversation className="flex-1">
            <ConversationContent>
              {results.length === 0 ? (
                <ConversationEmptyState
                  title="Start building your recipe"
                  description="Tell me what recipe you'd like to create or how you'd like to modify this recipe"
                />
              ) : (
                results.map((message, index) => {
                  // Filter out recipeId system notes from user messages
                  let displayText = message.text || '';
                  if (
                    message.role === 'user' &&
                    displayText.includes('[Recipe ID:')
                  ) {
                    const recipeIdMatch = displayText.match(
                      /\[Recipe ID: [^\]]+\]\n\n/,
                    );
                    if (recipeIdMatch) {
                      displayText = displayText.replace(recipeIdMatch[0], '');
                    }
                  }

                  return (
                    <Message
                      key={message.id || index}
                      from={message.role === 'user' ? 'user' : 'assistant'}
                    >
                      <MessageContent>
                        <Response>{displayText}</Response>
                      </MessageContent>
                    </Message>
                  );
                })
              )}
            </ConversationContent>
          </Conversation>

          {/* Input */}
          <div className="border-t p-4">
            <PromptInput onSubmit={handleSubmit}>
              <PromptInputTextarea
                placeholder="Tell me about your recipe..."
                disabled={isSubmitting}
              />
              <PromptInputSubmit
                status={isSubmitting ? 'submitted' : undefined}
              />
            </PromptInput>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
