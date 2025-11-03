import { convexQuery } from '@convex-dev/react-query';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';

export const Route = createFileRoute('/_authenticated/tasks/$taskId/')({
  component: TaskView,
  loader: async (opts) => {
    return {
      task: await opts.context.queryClient.prefetchQuery(
        convexQuery(api.tasks.getTask, {
          id: opts.params.taskId as Id<'tasks'>,
        }),
      ),
    };
  },
});

function TaskView() {
  const { taskId } = Route.useParams();
  const navigate = useNavigate();
  const { data: task } = useSuspenseQuery(
    convexQuery(api.tasks.getTask, { id: taskId as Id<'tasks'> }),
  );
  const toggleTask = useMutation(api.tasks.toggleTask);
  const deleteTask = useMutation(api.tasks.deleteTask);

  const handleToggle = async () => {
    await toggleTask({ id: taskId as Id<'tasks'> });
  };

  const handleDelete = async () => {
    await deleteTask({ id: taskId as Id<'tasks'> });
    navigate({ to: '/tasks' });
  };

  if (!task) {
    return (
      <main className="min-h-screen p-8">
        <div className="max-w-2xl mx-auto">
          <div className="mb-6">
            <Link
              to="/tasks"
              className="text-blue-600 dark:text-blue-400 hover:underline"
            >
              ← Back to Tasks
            </Link>
          </div>
          <div className="text-center py-16">
            <p className="text-lg text-gray-500 dark:text-gray-400">
              Task not found
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <Link
            to="/tasks"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← Back to Tasks
          </Link>
        </div>

        <div className="bg-white dark:bg-gray-900 rounded-lg border-2 border-gray-300 dark:border-gray-700 p-6">
          <div className="flex items-start gap-4 mb-6">
            <input
              type="checkbox"
              checked={task.completed}
              onChange={handleToggle}
              className="w-6 h-6 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-2 focus:ring-blue-500 cursor-pointer mt-1"
            />
            <div className="flex-1">
              <h1
                className={`text-3xl font-bold mb-2 ${
                  task.completed
                    ? 'line-through text-gray-500 dark:text-gray-400'
                    : 'text-gray-900 dark:text-gray-100'
                }`}
              >
                {task.text}
              </h1>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Created{' '}
                {new Date(task._creationTime).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
              <span
                className={`inline-block mt-2 px-3 py-1 rounded-full text-sm font-medium ${
                  task.completed
                    ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-300'
                }`}
              >
                {task.completed ? 'Completed' : 'Pending'}
              </span>
            </div>
          </div>

          <div className="flex gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
            <Link
              to="/tasks/$taskId/edit"
              params={{ taskId: task._id }}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors text-center focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              Edit Task
            </Link>
            <button
              onClick={handleDelete}
              className="px-4 py-2 bg-red-600 hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-600 text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
