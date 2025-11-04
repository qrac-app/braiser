import {
  Agent,
  listUIMessages,
  syncStreams,
  vStreamArgs,
} from '@convex-dev/agent';
import { google } from '@ai-sdk/google';
import { v } from 'convex/values';
import { paginationOptsValidator } from 'convex/server';
import { action, query } from './_generated/server';
import { components } from './_generated/api';
import { authComponent } from './auth';

// Initialize the chat agent with Google Gemini
const chatAgent = new Agent(components.agent, {
  name: 'Chat Agent',
  languageModel: google('gemini-2.0-flash-lite'),
  instructions: 'You are a helpful assistant.',
});

// Helper function to retry streamText with exponential backoff
async function streamTextWithRetry(
  thread: {
    streamText: (
      prompt: { prompt: string },
      options: { saveStreamDeltas: boolean },
    ) => Promise<unknown>;
  },
  prompt: string,
  maxRetries = 3,
  baseDelayMs = 1000,
): Promise<void> {
  let lastError: Error | unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      await thread.streamText({ prompt }, { saveStreamDeltas: true });
      return; // Success, exit retry loop
    } catch (error) {
      lastError = error;

      // Don't retry on the last attempt
      if (attempt === maxRetries) {
        break;
      }

      // Calculate exponential backoff delay
      const delayMs = baseDelayMs * Math.pow(2, attempt);

      // Check if error is transient (network errors, rate limits, etc.)
      const isTransientError =
        error instanceof Error &&
        (error.message.includes('network') ||
          error.message.includes('timeout') ||
          error.message.includes('rate limit') ||
          error.message.includes('503') ||
          error.message.includes('429') ||
          error.message.includes('ECONNRESET') ||
          error.message.includes('ETIMEDOUT'));

      if (isTransientError) {
        console.log(
          `streamText attempt ${attempt + 1} failed, retrying in ${delayMs}ms:`,
          error instanceof Error ? error.message : String(error),
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      } else {
        // Non-transient error, don't retry
        break;
      }
    }
  }

  // All retries exhausted or non-transient error
  throw lastError;
}

// Create a new chat thread and send an initial message
export const createThread = action({
  args: {
    prompt: v.string(),
  },
  returns: v.object({
    threadId: v.string(),
  }),
  handler: async (ctx, args) => {
    try {
      // Validate prompt early
      if (!args.prompt || args.prompt.trim().length === 0) {
        throw new Error('Prompt cannot be empty');
      }

      // Get authenticated user ID with validation
      // getAuthUser throws if user is not authenticated, so no null check needed
      const authUser = await authComponent.getAuthUser(ctx);
      if (!authUser._id) {
        throw new Error('Invalid user session. Please log in again.');
      }
      const userId = authUser._id;

      // Create thread and validate result
      // createThread always returns a result or throws, so no null check needed
      const { threadId, thread } = await chatAgent.createThread(ctx, {
        userId,
      });

      if (
        !threadId ||
        typeof threadId !== 'string' ||
        threadId.trim().length === 0
      ) {
        throw new Error('Invalid thread ID returned from chat creation.');
      }

      if (typeof thread.streamText !== 'function') {
        throw new Error('Invalid thread object returned from chat creation.');
      }

      // Stream text with retry logic
      try {
        await streamTextWithRetry(thread, args.prompt);
      } catch (streamError) {
        // Log contextual details for debugging
        console.error('streamText failed in createThread:', {
          userId,
          threadId,
          prompt: args.prompt.substring(0, 100), // Log first 100 chars
          error:
            streamError instanceof Error
              ? streamError.message
              : String(streamError),
          stack: streamError instanceof Error ? streamError.stack : undefined,
        });

        // Rethrow with user-friendly message
        throw new Error(
          'Failed to generate response. Please try again. If the problem persists, the service may be temporarily unavailable.',
        );
      }

      return {
        threadId,
      };
    } catch (error) {
      // Re-throw user-friendly errors as-is
      if (error instanceof Error) {
        throw error;
      }
      // Wrap unknown errors
      throw new Error(
        'An unexpected error occurred while creating the chat thread.',
      );
    }
  },
});

// Send a message to an existing thread
export const sendMessage = action({
  args: {
    threadId: v.string(),
    prompt: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    try {
      // Validate args early
      if (
        !args.threadId ||
        typeof args.threadId !== 'string' ||
        args.threadId.trim().length === 0
      ) {
        throw new Error('Invalid thread ID. Please provide a valid thread ID.');
      }

      if (!args.prompt || args.prompt.trim().length === 0) {
        throw new Error('Prompt cannot be empty');
      }

      // Get authenticated user ID with validation
      // getAuthUser throws if user is not authenticated, so no null check needed
      const authUser = await authComponent.getAuthUser(ctx);
      if (!authUser._id) {
        throw new Error('Invalid user session. Please log in again.');
      }
      const userId = authUser._id;

      // Continue thread and validate result
      // continueThread always returns a result or throws, so no null check needed
      const { thread } = await chatAgent.continueThread(ctx, {
        threadId: args.threadId,
        userId,
      });

      if (typeof thread.streamText !== 'function') {
        throw new Error(
          'Invalid thread object returned. The thread may have been deleted or corrupted.',
        );
      }

      // Stream text with retry logic
      try {
        await streamTextWithRetry(thread, args.prompt);
      } catch (streamError) {
        // Log contextual details for debugging
        console.error('streamText failed in sendMessage:', {
          userId,
          threadId: args.threadId,
          prompt: args.prompt.substring(0, 100), // Log first 100 chars
          error:
            streamError instanceof Error
              ? streamError.message
              : String(streamError),
          stack: streamError instanceof Error ? streamError.stack : undefined,
        });

        // Rethrow with user-friendly message
        throw new Error(
          'Failed to generate response. Please try again. If the problem persists, the service may be temporarily unavailable.',
        );
      }

      return null;
    } catch (error) {
      // Re-throw user-friendly errors as-is
      if (error instanceof Error) {
        throw error;
      }
      // Wrap unknown errors
      throw new Error(
        'An unexpected error occurred while sending the message.',
      );
    }
  },
});

// Get messages for a thread using UI-friendly format
export const getThreadMessages = query({
  args: {
    threadId: v.string(),
    paginationOpts: paginationOptsValidator,
    streamArgs: vStreamArgs,
  },
  handler: async (ctx, args) => {
    // Get authenticated user - throws if not authenticated
    const authUser = await authComponent.getAuthUser(ctx);
    if (!authUser._id) {
      throw new Error('Invalid user session. Please log in again.');
    }
    const userId = authUser._id;

    // Load thread record to check authorization
    const thread = await ctx.runQuery(components.agent.threads.getThread, {
      threadId: args.threadId,
    });

    if (!thread) {
      throw new Error('Thread not found.');
    }

    // Verify the requester has access to read this thread
    // Check if the thread's userId matches the requester's userId
    if (!thread.userId) {
      throw new Error('Thread access denied: Thread has no associated user.');
    }
    if (thread.userId !== userId) {
      throw new Error(
        'Unauthorized: You do not have permission to access this thread.',
      );
    }

    // Authorization check passed, proceed to fetch messages and streams
    const paginated = await listUIMessages(ctx, components.agent, {
      threadId: args.threadId,
      paginationOpts: args.paginationOpts,
    });
    const streams = await syncStreams(ctx, components.agent, args);
    return { ...paginated, streams };
  },
});
