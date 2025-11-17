import { useCustomer } from 'autumn-js/react';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Badge } from '~/components/ui/badge';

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
  const { customer, isLoading } = useCustomer();

  // Handle loading state
  if (isLoading) {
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

  // Handle no customer state
  if (!customer) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">No active subscription found.</p>
        </CardContent>
      </Card>
    );
  }

  // Handle empty products array
  if (customer.products.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Subscription</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            No active subscription. You're currently on the free tier.
          </p>
        </CardContent>
      </Card>
    );
  }

  // TypeScript now knows customer.products[0] exists due to length check
  const activeProduct = customer.products[0];

  // Guard against missing optional fields
  if (
    !activeProduct.current_period_start ||
    !activeProduct.current_period_end
  ) {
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
            <p className="text-lg">{activeProduct.name ?? 'Unknown'}</p>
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
          <p className="text-lg">{activeProduct.name ?? 'Unknown'}</p>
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
