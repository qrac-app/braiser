import { createFileRoute } from '@tanstack/react-router';
import { api } from '@convex/_generated/api';
import { Button } from '~/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { SettingsSkeleton } from '~/components/ui/settings-skeleton';
import { SettingsProfile } from '~/components/settings/settings-profile';
import { SettingsStats } from '~/components/settings/settings-stats';
import { SettingsSubscription } from '~/components/settings/settings-subscription';

const validTabs = ['profile', 'stats', 'subscription'] as const;

type TabValue = (typeof validTabs)[number];

function isValidTabValue(value: unknown): value is TabValue {
  return typeof value === 'string' && validTabs.includes(value as TabValue);
}

export const Route = createFileRoute('/_authenticated/settings')({
  loader: async ({ context }) => {
    // Prefetch user data and stats in parallel - ConvexQueryClient will handle caching
    await Promise.all([
      context.convexClient.query(api.auth.getCurrentUser),
      context.convexClient.query(api.users.getUserStats),
    ]);
  },
  pendingComponent: SettingsSkeleton,
  errorComponent: ({ error, reset }) => (
    <div className="container mx-auto p-8 space-y-8">
      <div className="flex flex-col items-center justify-center py-12 space-y-4">
        <h2 className="text-2xl font-bold">Error loading settings</h2>
        <p className="text-muted-foreground text-center max-w-md">
          {error.message || 'Something went wrong while loading your settings'}
        </p>
        <Button onClick={reset}>Try Again</Button>
      </div>
    </div>
  ),
  component: Settings,
  validateSearch: (search: Record<string, unknown>) => {
    const tab = search.tab;
    return {
      tab: (isValidTabValue(tab) ? tab : 'profile') satisfies TabValue,
    };
  },
});

function Settings() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const activeTab: TabValue = tab;

  // Update URL when tab changes
  const setActiveTab = (newTab: TabValue) => {
    navigate({
      search: { tab: newTab },
      replace: true,
    });
  };

  // Wrapper to handle string from Tabs component and validate it
  const handleTabChange = (value: string) => {
    const validTab: TabValue = isValidTabValue(value) ? value : 'profile';
    setActiveTab(validTab);
  };

  return (
    <div className="container mx-auto p-8 space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>

      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="w-full"
      >
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="stats">Stats</TabsTrigger>
          <TabsTrigger value="subscription">Subscription</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="space-y-6">
          <SettingsProfile />
        </TabsContent>

        <TabsContent value="stats" className="space-y-6">
          <SettingsStats />
        </TabsContent>

        <TabsContent value="subscription" className="space-y-6">
          <SettingsSubscription />
        </TabsContent>
      </Tabs>
    </div>
  );
}
