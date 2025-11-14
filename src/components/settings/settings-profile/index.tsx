import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';

function getUserInitials(name: string | undefined): string {
  if (!name) return 'U';
  const names = name.split(' ');
  if (names.length >= 2) {
    return `${names[0][0]}${names[1][0]}`.toUpperCase();
  }
  return name[0].toUpperCase() || 'U';
}

export function SettingsProfile() {
  const user = useQuery(api.auth.getCurrentUser);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile Information</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {user === undefined ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : user === null ? (
          <p className="text-muted-foreground">User not found</p>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <Avatar className="h-20 w-20">
                {user.image && (
                  <AvatarImage src={user.image} alt={user.name || 'User'} />
                )}
                <AvatarFallback className="text-2xl">
                  {getUserInitials(user.name)}
                </AvatarFallback>
              </Avatar>
              <div>
                {user.name && (
                  <p className="text-lg font-semibold">{user.name}</p>
                )}
                {user.email && (
                  <p className="text-sm text-muted-foreground">{user.email}</p>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
