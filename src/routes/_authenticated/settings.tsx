import { createFileRoute } from '@tanstack/react-router';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { SettingsProfile } from '~/components/settings/settings-profile';
import { SettingsStats } from '~/components/settings/settings-stats';
import { SettingsSubscription } from '~/components/settings/settings-subscription';

const validTabs = ['profile', 'stats', 'subscription'] as const;

type TabValue = (typeof validTabs)[number];

function isValidTabValue(value: unknown): value is TabValue {
  return typeof value === 'string' && validTabs.includes(value as TabValue);
}

export const Route = createFileRoute('/_authenticated/settings')({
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
      to: '/settings',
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
