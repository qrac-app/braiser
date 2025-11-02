import { Link, createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  component: Home,
});

function Home() {
  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-5xl font-bold text-center mb-2">braiser</h1>
        <p className="text-center text-gray-600 dark:text-gray-400 mb-8">
          Welcome to your task management app
        </p>

        <div className="text-center">
          <Link
            to="/tasks"
            className="inline-block px-6 py-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            View Tasks
          </Link>
        </div>
      </div>
    </main>
  );
}
