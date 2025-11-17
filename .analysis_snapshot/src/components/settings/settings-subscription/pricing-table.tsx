import { PricingTable } from 'autumn-js/react';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';

export function SettingsPricingTable() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Pricing Plans</CardTitle>
      </CardHeader>
      <CardContent>
        <PricingTable />
      </CardContent>
    </Card>
  );
}
