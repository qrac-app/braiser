import { v } from 'convex/values';
import { mutation, query } from './_generated/server';

/**
 * List all tasks ordered by creation time (oldest first).
 */
export const listTasks = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id('tasks'),
      _creationTime: v.number(),
      text: v.string(),
      completed: v.boolean(),
    }),
  ),
  handler: async (ctx) => {
    const tasks = await ctx.db.query('tasks').order('asc').collect();
    return tasks;
  },
});

/**
 * Add a new task.
 */
export const addTask = mutation({
  args: {
    text: v.string(),
  },
  returns: v.id('tasks'),
  handler: async (ctx, args) => {
    const id = await ctx.db.insert('tasks', {
      text: args.text,
      completed: false,
    });
    return id;
  },
});

/**
 * Toggle the completion status of a task.
 */
export const toggleTask = mutation({
  args: {
    id: v.id('tasks'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const task = await ctx.db.get(args.id);
    if (!task) {
      throw new Error('Task not found');
    }
    await ctx.db.patch(args.id, {
      completed: !task.completed,
    });
    return null;
  },
});

/**
 * Update the text of a task.
 */
export const updateTask = mutation({
  args: {
    id: v.id('tasks'),
    text: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const task = await ctx.db.get(args.id);
    if (!task) {
      throw new Error('Task not found');
    }
    await ctx.db.patch(args.id, {
      text: args.text,
    });
    return null;
  },
});

/**
 * Get a single task by ID.
 */
export const getTask = query({
  args: {
    id: v.id('tasks'),
  },
  returns: v.union(
    v.object({
      _id: v.id('tasks'),
      _creationTime: v.number(),
      text: v.string(),
      completed: v.boolean(),
    }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Delete a task.
 */
export const deleteTask = mutation({
  args: {
    id: v.id('tasks'),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return null;
  },
});
