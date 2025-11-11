import { useNavigate } from '@tanstack/react-router';
import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { toast } from 'sonner';
import { authClient } from '~/lib/auth-client';
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';
import { getErrorMessage } from '~/lib/error-utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';

function getUserInitials(name: string | undefined): string {
  if (!name) return 'U';
  const names = name.split(' ');
  if (names.length >= 2) {
    return `${names[0][0]}${names[1][0]}`.toUpperCase();
  }
  return name[0].toUpperCase() || 'U';
}

export function UserMenu() {
  const navigate = useNavigate();
  const user = useQuery(api.auth.getCurrentUser);

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
      navigate({ to: '/' });
    } catch (error) {
      console.error('Sign out failed:', error);
      toast.error('Failed to sign out', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
    }
  };

  const getAriaLabel = () => {
    if (user === undefined) {
      return 'Loading user';
    }
    if (user.name) {
      return `Open menu for ${user.name}`;
    }
    return 'Open user menu';
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          aria-label={getAriaLabel()}
          className="relative flex h-9 w-9 items-center justify-center rounded-full outline-none ring-offset-background transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {user === undefined ? (
            <div className="h-9 w-9 animate-pulse rounded-full bg-muted" />
          ) : (
            <Avatar className="h-9 w-9">
              {user.image && (
                <AvatarImage src={user.image} alt={user.name || 'User'} />
              )}
              <AvatarFallback>{getUserInitials(user.name)}</AvatarFallback>
            </Avatar>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {user && (
          <>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                {user.name && (
                  <p className="text-sm font-medium leading-none">
                    {user.name}
                  </p>
                )}
                {user.email && (
                  <p className="text-xs leading-none text-muted-foreground">
                    {user.email}
                  </p>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem variant="destructive" onClick={handleSignOut}>
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
