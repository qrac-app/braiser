import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';

// The schema is entirely optional.
// You can delete this file (schema.ts) and the
// app will continue to work.
// The schema provides more precise TypeScript types.
export default defineSchema({
  tasks: defineTable({
    text: v.string(),
    completed: v.boolean(),
  }),
  users: defineTable({
    name: v.string(),
    email: v.string(),
    avatar: v.optional(v.union(v.null(), v.string())),
    createdAt: v.number(),
    updatedAt: v.number(),
    role: v.optional(v.union(v.null(), v.string())),
    authId: v.string(),
  })
    .index('email_name', ['email', 'name'])
    .index('name', ['name'])
    .index('authId', ['authId']),
});
