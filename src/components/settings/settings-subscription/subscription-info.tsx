import { useCustomer } from 'autumn-js/react';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';

interface Product {
  id: string;
  name: string;
  status: string;
  current_period_start: number;
  current_period_end: number;
  started_at: number;
  canceled_at: number | null;
}

interface Customer {
  products: Array<Product>;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function getStatusBadgeVariant(
  status: string,
): 'default' | 'secondary' | 'destructive' | 'outline' {
  switch (status) {
    case 'active':
      return 'default';
    case 'trialing':
      return 'secondary';
    case 'canceled':
      return 'destructive';
    default:
      return 'outline';
  }
}

export function SubscriptionInfo() {
  const { customer } = useCustomer();

  console.log('customer', customer);

  if (!customer) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Loading subscription information...
          </p>
        </CardContent>
      </Card>
    );
  }

  const customerData = customer as Customer;
  const activeProduct = customerData.products[0];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Subscription</CardTitle>
          <Badge variant={getStatusBadgeVariant(activeProduct.status)}>
            {activeProduct.status.charAt(0).toUpperCase() +
              activeProduct.status.slice(1)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm font-medium">Plan</p>
          <p className="text-lg">{activeProduct.name}</p>
        </div>
        <div>
          <p className="text-sm font-medium">Current Period</p>
          <p className="text-sm text-muted-foreground">
            {formatDate(activeProduct.current_period_start)} -{' '}
            {formatDate(activeProduct.current_period_end)}
          </p>
        </div>
        <div>
          <p className="text-sm font-medium">Started</p>
          <p className="text-sm text-muted-foreground">
            {formatDate(activeProduct.started_at)}
          </p>
        </div>
        {activeProduct.canceled_at && (
          <div>
            <p className="text-sm font-medium text-destructive">Canceled</p>
            <p className="text-sm text-muted-foreground">
              {formatDate(activeProduct.canceled_at)}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
