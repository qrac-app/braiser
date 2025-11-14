import { createFileRoute } from '@tanstack/react-router';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { SettingsProfile } from '~/components/settings/settings-profile';
import { SettingsStats } from '~/components/settings/settings-stats';
import { SettingsSubscription } from '~/components/settings/settings-subscription';

const validTabs = ['profile', 'stats', 'subscription'] as const;

type TabValue = (typeof validTabs)[number];

export const Route = createFileRoute('/_authenticated/settings')({
  component: Settings,
  validateSearch: (search: Record<string, unknown>) => {
    const tab = search.tab as string | undefined;
    const isValidTab = tab && validTabs.includes(tab as TabValue);
    return {
      tab: (isValidTab ? tab : 'profile') as TabValue,
    };
  },
});

function Settings() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const activeTab = tab;

  // Update URL when tab changes
  const setActiveTab = (newTab: string) => {
    // Validate that the tab is a valid tab value
    const validTab = validTabs.includes(newTab as TabValue)
      ? (newTab as TabValue)
      : 'profile';
    navigate({
      to: '/settings',
      search: { tab: validTab },
      replace: true,
    });
  };

  return (
    <div className="container mx-auto p-8 space-y-8">
      <h1 className="text-3xl font-bold">Settings</h1>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
