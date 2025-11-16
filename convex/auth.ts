import { convex } from '@convex-dev/better-auth/plugins';
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';
import { createClient } from '@convex-dev/better-auth';
import { components, internal } from './_generated/api';
import { query } from './_generated/server';
import authSchema from './betterAuth/schema';
import type { AuthFunctions, GenericCtx } from '@convex-dev/better-auth';
import type { DataModel } from './_generated/dataModel';

const siteUrl = process.env.SITE_URL!;

// Custom error class for email whitelist validation
class EmailNotAuthorizedError extends Error {
  code = 'EMAIL_NOT_AUTHORIZED' as const;
  constructor(message: string) {
    super(message);
    this.name = 'EmailNotAuthorizedError';
  }
}

// Parse allowed emails from environment variable (comma-separated)
// ALLOWED_EMAILS is required - authentication is restricted to whitelisted emails
// Unless DISABLE_EMAIL_RESTRICTION is set to 'true', in which case all emails are allowed
const getAllowedEmails = (): Array<string> | null => {
  // Check if email restriction is disabled
  if (process.env.DISABLE_EMAIL_RESTRICTION === 'true') {
    return null;
  }

  const allowedEmailsEnv = process.env.ALLOWED_EMAILS;
  if (!allowedEmailsEnv || allowedEmailsEnv.trim() === '') {
    throw new Error(
      'ALLOWED_EMAILS environment variable is required. Please set it in your Convex dashboard.',
    );
  }
  const emails = allowedEmailsEnv
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);

  if (emails.length === 0) {
    throw new Error(
      'ALLOWED_EMAILS must contain at least one valid email address.',
    );
  }

  return emails;
};

const authFunctions: AuthFunctions = internal.auth;

// The component client has methods needed for integrating Convex with Better Auth,
// as well as helper methods for general use.
export const authComponent = createClient<DataModel, typeof authSchema>(
  components.betterAuth,
  {
    local: {
      schema: authSchema,
    },
    authFunctions,
    triggers: {
      user: {
        onCreate: async (ctx, user) => {
          // Validate email against whitelist (if restriction is enabled)
          const allowedEmails = getAllowedEmails();
          if (allowedEmails !== null) {
            const normalizedEmail = user.email.toLowerCase().trim();

            if (!allowedEmails.includes(normalizedEmail)) {
              // Delete the user from BetterAuth since they're not authorized
              await ctx.runMutation(components.betterAuth.adapter.deleteOne, {
                input: {
                  model: 'user',
                  where: [
                    {
                      field: '_id',
                      operator: 'eq',
                      value: user._id,
                    },
                  ],
                },
              });
              throw new EmailNotAuthorizedError(
                'This email address is not authorized to sign up. Please contact an administrator.',
              );
            }
          }

          const existingUsers = await ctx.db.query('users').collect();
          const isFirstUser = existingUsers.length === 0;
          const userRole = isFirstUser ? 'admin' : user.role || 'user';

          if (isFirstUser) {
            // If the user is the first user, update the user role to admin in Better Auth
            await ctx.runMutation(components.betterAuth.adapter.updateOne, {
              input: {
                model: 'user',
                update: {
                  role: 'admin',
                },
                where: [
                  {
                    field: '_id',
                    operator: 'eq',
                    value: user._id,
                  },
                ],
              },
            });
          }

          // Insert the user into the users table
          await ctx.db.insert('users', {
            name: user.name,
            email: user.email,
            avatar: user.image || undefined,
            role: userRole,
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
            authId: user._id,
          });
        },
        onUpdate: async (ctx, updatedUser, _originalUser) => {
          const user = await ctx.db
            .query('users')
            .withIndex('authId', (q) => q.eq('authId', updatedUser._id))
            .unique();

          // Update the user in the users table
          if (user) {
            await ctx.db.patch(user._id, {
              name: updatedUser.name,
              email: updatedUser.email,
              avatar: updatedUser.image || undefined,
              role: updatedUser.role || undefined,
              updatedAt: updatedUser.updatedAt,
            });
          }
        },
        onDelete: async (ctx, deletedUser) => {
          // Delete the user from the users table
          const user = await ctx.db
            .query('users')
            .withIndex('authId', (q) => q.eq('authId', deletedUser._id))
            .unique();

          if (user) {
            await ctx.db.delete(user._id);
          }
        },
      },
    },
  },
);

export const { onCreate, onUpdate, onDelete } = authComponent.triggersApi();

export const createAuth = (
  ctx: GenericCtx<DataModel>,
  { optionsOnly } = { optionsOnly: false },
) => {
  return betterAuth({
    // disable logging when createAuth is called just to generate options.
    // this is not required, but there's a lot of noise in logs without it.
    logger: {
      disabled: optionsOnly,
    },
    baseURL: siteUrl,
    database: authComponent.adapter(ctx),
    // Configure simple, non-verified email/password to get started
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
    },
    plugins: [
      admin(),
      // The Convex plugin is required for Convex compatibility
      convex(),
    ],
  });
};

// Example function for getting the current user
// Returns null if user is not authenticated (instead of throwing)
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    try {
      return await authComponent.getAuthUser(ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Only treat explicit unauthenticated cases as null
      if (/unauth|not\s*auth|no\s*session/i.test(msg)) return null;
      // Log unexpected failures for visibility and rethrow
      console.error('getCurrentUser unexpected error:', err);
      throw err;
    }
  },
});
