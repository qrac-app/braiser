import { authComponent } from './auth';
import type { Id } from './_generated/dataModel';

/**
 * Get authenticated user ID from users table, throwing if not authenticated.
 *
 * This function:
 * 1. Gets the authenticated user from Better Auth
 * 2. Looks up the user in the users table by authId
 * 3. Returns the user's ID from the users table
 *
 * Use this in queries and mutations that need database access.
 * For actions (which don't have database access), use getAuthenticatedAuthUserId
 * from recipeAgent/utils.ts instead.
 */
export async function getAuthenticatedUserId(ctx: any): Promise<Id<'users'>> {
  const authUser = await authComponent.getAuthUser(ctx);
  if (!authUser._id) {
    throw new Error('Invalid user session. Please log in again.');
  }

  // Look up user in users table by authId
  const user = await ctx.db
    .query('users')
    .withIndex('authId', (q: any) => q.eq('authId', authUser._id))
    .unique();

  if (!user) {
    throw new Error('User not found in users table');
  }

  return user._id;
}

/**
 * Check if an error message indicates an authentication error.
 * Used to gracefully handle auth errors during sign-out or transient auth issues.
 */
export function isAuthError(errorMessage: string): boolean {
  return (
    errorMessage.includes('Unauthenticated') ||
    errorMessage.includes('Invalid user session')
  );
}
