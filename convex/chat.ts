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

// Create a new chat thread and send an initial message
export const createThread = action({
  args: {
    prompt: v.string(),
  },
  returns: v.object({
    threadId: v.string(),
  }),
  handler: async (ctx, args) => {
    // Get authenticated user ID
    const authUser = await authComponent.getAuthUser(ctx);
    const userId = authUser._id;

    const { threadId, thread } = await chatAgent.createThread(ctx, {
      userId,
    });
    await thread.streamText(
      { prompt: args.prompt },
      { saveStreamDeltas: true },
    );
    return {
      threadId,
    };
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
    // Get authenticated user ID
    const authUser = await authComponent.getAuthUser(ctx);
    const userId = authUser._id;

    const { thread } = await chatAgent.continueThread(ctx, {
      threadId: args.threadId,
      userId,
    });
    await thread.streamText(
      { prompt: args.prompt },
      { saveStreamDeltas: true },
    );
    return null;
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
    const paginated = await listUIMessages(ctx, components.agent, {
      threadId: args.threadId,
      paginationOpts: args.paginationOpts,
    });
    const streams = await syncStreams(ctx, components.agent, args);
    return { ...paginated, streams };
  },
});
