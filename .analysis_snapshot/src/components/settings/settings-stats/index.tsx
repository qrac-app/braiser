import { useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';

interface StatCardProps {
  title: string;
  value: number | undefined;
  isLoading: boolean;
}

function StatCard({ title, value, isLoading }: StatCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-muted-foreground">Loading...</p>
        ) : (
          <p className="text-3xl font-bold">{value ?? 0}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function SettingsStats() {
  const stats = useQuery(api.users.getUserStats);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <StatCard
        title="Recipes Created"
        value={stats?.recipeCount}
        isLoading={stats === undefined}
      />
      <StatCard
        title="Collaborators"
        value={stats?.collaboratorCount}
        isLoading={stats === undefined}
      />
    </div>
  );
}
