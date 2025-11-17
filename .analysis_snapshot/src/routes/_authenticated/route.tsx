import { Outlet, createFileRoute, redirect } from '@tanstack/react-router';
import { fetchAuth } from '~/lib/auth-utils';
import { Header } from '~/components/layout/header';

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
  return (
    <>
      <Header />
      <Outlet />
    </>
  );
}
