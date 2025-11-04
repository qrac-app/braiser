import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { Authenticated } from 'convex/react';
import { authClient } from '~/lib/auth-client';
import { Button } from '~/components/ui/button';

export const Route = createFileRoute('/_authenticated/dashboard')({
  component: Dashboard,
});

function Dashboard() {
  const navigate = useNavigate();

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
      navigate({ to: '/' });
    } catch (error) {
      console.error('Sign out failed:', error);
      // Consider showing a toast notification to the user
    }
  };

  return (
    <Authenticated>
      <main className="min-h-screen p-8">
        <div className="max-w-2xl mx-auto">
          <div className="flex justify-end mb-4">
            <Button variant="outline" onClick={handleSignOut}>
              Sign out
            </Button>
          </div>
          <h1 className="text-5xl font-bold text-center mb-2">braiser</h1>
          <p className="text-center text-gray-600 dark:text-gray-400 mb-8">
            Your AI-powered recipe companion
          </p>

          <div className="text-center space-x-4">
            <Link
              to="/tasks"
              className="inline-block px-6 py-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              View Tasks
            </Link>
            <Link
              to="/chats"
              className="inline-block px-6 py-3 bg-green-600 hover:bg-green-700 dark:bg-green-500 dark:hover:bg-green-600 text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2"
            >
              Start Chat
            </Link>
          </div>
        </div>
      </main>
    </Authenticated>
  );
}
