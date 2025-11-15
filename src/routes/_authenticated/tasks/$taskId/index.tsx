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
            <Link to="/tasks" className="text-primary hover:underline">
              ← Back to Tasks
            </Link>
          </div>
          <div className="text-center py-16">
            <p className="text-lg text-muted-foreground">Task not found</p>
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

        <div className="bg-card rounded-lg border-2 border-border p-6">
          <div className="flex items-start gap-4 mb-6">
            <input
              type="checkbox"
              checked={task.completed}
              onChange={handleToggle}
              className="w-6 h-6 rounded border-border text-primary focus:ring-2 focus:ring-ring cursor-pointer mt-1"
            />
            <div className="flex-1">
              <h1
                className={`text-3xl font-bold mb-2 ${
                  task.completed
                    ? 'line-through text-muted-foreground'
                    : 'text-foreground'
                }`}
              >
                {task.text}
              </h1>
              <p className="text-sm text-muted-foreground">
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
                    ? 'bg-green-500/10 text-green-700 dark:text-green-300'
                    : 'bg-muted text-muted-foreground'
                }`}
              >
                {task.completed ? 'Completed' : 'Pending'}
              </span>
            </div>
          </div>

          <div className="flex gap-3 pt-4 border-t border-border">
            <Link
              to="/tasks/$taskId/edit"
              params={{ taskId: task._id }}
              className="flex-1 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold rounded-lg transition-colors text-center focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            >
              Edit Task
            </Link>
            <button
              onClick={handleDelete}
              className="px-4 py-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
