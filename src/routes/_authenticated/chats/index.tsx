import { Link, createFileRoute } from '@tanstack/react-router';
import { useAction } from 'convex/react';
import { useState } from 'react';
import { useUIMessages } from '@convex-dev/agent/react';
import { api } from '../../../../convex/_generated/api';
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

export const Route = createFileRoute('/_authenticated/chats/')({
  component: Chats,
});

function Chats() {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const createThread = useAction(api.chat.createThread);
  const sendMessage = useAction(api.chat.sendMessage);

  // Load messages with streaming support
  const { results } = useUIMessages(
    api.chat.getThreadMessages,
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
        // Create new thread
        const result = await createThread({ prompt: userMessage });
        setThreadId(result.threadId);
      } else {
        // Send message to existing thread
        await sendMessage({
          threadId,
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
    <main className="flex h-screen flex-col">
      <div className="border-b p-4">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <h1 className="text-2xl font-bold">Chat</h1>
          <Link
            to="/dashboard"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← Back to Dashboard
          </Link>
        </div>
      </div>

      <div className="flex-1 flex flex-col max-w-4xl mx-auto w-full">
        <Conversation>
          <ConversationContent>
            {results.length === 0 ? (
              <ConversationEmptyState
                title="Start a conversation"
                description="Ask me anything and I'll help you!"
              />
            ) : (
              results.map((message, index) => (
                <Message
                  key={message.id || index}
                  from={message.role === 'user' ? 'user' : 'assistant'}
                >
                  <MessageContent>
                    <Response>{message.text}</Response>
                  </MessageContent>
                </Message>
              ))
            )}
          </ConversationContent>
        </Conversation>

        <div className="border-t p-4">
          <PromptInput onSubmit={handleSubmit}>
            <PromptInputTextarea
              placeholder="Type your message here..."
              disabled={isSubmitting}
            />
            <PromptInputSubmit
              status={isSubmitting ? 'submitted' : undefined}
            />
          </PromptInput>
        </div>
      </div>
    </main>
  );
}
