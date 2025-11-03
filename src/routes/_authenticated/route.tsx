import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';
import { fetchAuth } from '~/lib/auth-utils';

export const Route = createFileRoute('/_authenticated')({
  beforeLoad: async () => {
    const { userId } = await fetchAuth();
    // Redirect unauthenticated users to home
    if (!userId) {
      throw redirect({
        to: '/',
      });
    }
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  return <Outlet />;
}
