import { convexQuery } from '@convex-dev/react-query';
import { useSuspenseQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useEffect, useState } from 'react';
import { api } from '../../../../../convex/_generated/api';
import type { Id } from '../../../../../convex/_generated/dataModel';

export const Route = createFileRoute('/_authenticated/tasks/$taskId/edit')({
  component: EditTask,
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

function EditTask() {
  const { taskId } = Route.useParams();
  const navigate = useNavigate();
  const { data: task } = useSuspenseQuery(
    convexQuery(api.tasks.getTask, { id: taskId as Id<'tasks'> }),
  );
  const updateTask = useMutation(api.tasks.updateTask);

  const [text, setText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (task) {
      setText(task.text);
    }
  }, [task]);

  const handleSave = async () => {
    if (!text.trim() || !task) return;

    setIsSaving(true);
    try {
      await updateTask({ id: task._id, text: text.trim() });
      navigate({ to: '/tasks/$taskId', params: { taskId: task._id } });
    } catch (error) {
      console.error('Failed to update task:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    if (task) {
      navigate({ to: '/tasks/$taskId', params: { taskId: task._id } });
    } else {
      navigate({ to: '/tasks' });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      void handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  };

  if (!task) {
    return (
      <main className="min-h-screen p-8">
        <div className="max-w-2xl mx-auto">
          <div className="text-center py-16">
            <p className="text-lg text-gray-500 dark:text-gray-400">
              Task not found
            </p>
            <button
              onClick={() => navigate({ to: '/tasks' })}
              className="mt-4 px-4 py-2 text-blue-600 dark:text-blue-400 underline hover:no-underline"
            >
              Back to tasks
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-4xl font-bold text-center mb-8">Edit Task</h1>

        <div className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="task-text"
              className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2"
            >
              Task Text
            </label>
            <input
              id="task-text"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="What needs to be done?"
              className="w-full px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors"
              autoFocus
            />
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Press Enter to save, Escape to cancel
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              disabled={!text.trim() || isSaving}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 disabled:bg-gray-400 dark:disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
            >
              {isSaving ? 'Saving...' : 'Save'}
            </button>
            <button
              onClick={handleCancel}
              disabled={isSaving}
              className="px-6 py-3 bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 disabled:bg-gray-400 dark:disabled:bg-gray-600 disabled:cursor-not-allowed text-gray-900 dark:text-gray-100 font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
