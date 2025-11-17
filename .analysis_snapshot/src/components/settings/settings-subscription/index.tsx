import { SettingsPricingTable } from './pricing-table';
import { SubscriptionInfo } from './subscription-info';

export function SettingsSubscription() {
  return (
    <div className="space-y-6">
      <SubscriptionInfo />
      <SettingsPricingTable />
    </div>
  );
}
