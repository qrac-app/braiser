import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';
import { fetchAuth } from '~/lib/auth-utils';

export const Route = createFileRoute('/_unauthenticated')({
  beforeLoad: async () => {
    const { userId } = await fetchAuth();
    // Redirect authenticated users to dashboard
    if (userId) {
      throw redirect({
        to: '/dashboard',
      });
    }
  },
  component: UnauthenticatedLayout,
});

function UnauthenticatedLayout() {
  return <Outlet />;
}
