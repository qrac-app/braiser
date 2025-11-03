import { convexQuery } from '@convex-dev/react-query';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useState } from 'react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';

export const Route = createFileRoute('/_authenticated/tasks/')({
  component: Tasks,
  loader: async (opts) => {
    return {
      tasks: await opts.context.queryClient.prefetchQuery(
        convexQuery(api.tasks.listTasks, {}),
      ),
    };
  },
});

function Tasks() {
  const { data: tasks } = useSuspenseQuery(
    convexQuery(api.tasks.listTasks, {}),
  );
  const addTask = useMutation(api.tasks.addTask);
  const toggleTask = useMutation(api.tasks.toggleTask);
  const deleteTask = useMutation(api.tasks.deleteTask);

  const [inputValue, setInputValue] = useState('');

  const handleAddTask = async () => {
    if (inputValue.trim()) {
      await addTask({ text: inputValue.trim() });
      setInputValue('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      void handleAddTask();
    }
  };

  const completedCount = tasks.filter((task) => task.completed).length;
  const totalCount = tasks.length;

  return (
    <main className="min-h-screen p-8">
      <div className="max-w-2xl mx-auto">
        <div className="mb-6">
          <Link
            to="/dashboard"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            ← Back to Home
          </Link>
        </div>
        <h1 className="text-5xl font-bold text-center mb-2">Tasks</h1>
        <p className="text-center text-gray-600 dark:text-gray-400 mb-8">
          {totalCount === 0
            ? 'No tasks yet. Add one below!'
            : `${completedCount} of ${totalCount} completed`}
        </p>

        {/* Add Task Input */}
        <div className="flex gap-2 mb-8">
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="What needs to be done?"
            className="flex-1 px-4 py-3 rounded-lg border-2 border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-blue-500 dark:focus:border-blue-400 transition-colors"
          />
          <button
            onClick={handleAddTask}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 text-white font-semibold rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
          >
            Add
          </button>
        </div>

        {/* Task List */}
        {tasks.length === 0 ? (
          <div className="text-center py-16 text-gray-500 dark:text-gray-400">
            <p className="text-lg">Your task list is empty!</p>
            <p className="text-sm mt-2">Add a task above to get started.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((task) => (
              <TaskItem
                key={task._id}
                task={task}
                onToggle={() => toggleTask({ id: task._id })}
                onDelete={() => deleteTask({ id: task._id })}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

function TaskItem({
  task,
  onToggle,
  onDelete,
}: {
  task: {
    _id: Id<'tasks'>;
    text: string;
    completed: boolean;
  };
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-3 p-4 rounded-lg border-2 transition-all ${
        task.completed
          ? 'bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700'
          : 'bg-white dark:bg-gray-900 border-gray-300 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-600'
      }`}
    >
      <input
        type="checkbox"
        checked={task.completed}
        onChange={onToggle}
        className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-2 focus:ring-blue-500 cursor-pointer"
      />
      <span
        className={`flex-1 ${
          task.completed
            ? 'line-through text-gray-500 dark:text-gray-400'
            : 'text-gray-900 dark:text-gray-100'
        }`}
      >
        {task.text}
      </span>
      <Link
        to="/tasks/$taskId"
        params={{ taskId: task._id }}
        className="px-3 py-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        aria-label="View task"
      >
        View
      </Link>
      <button
        onClick={onDelete}
        className="px-3 py-1 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-red-500"
        aria-label="Delete task"
      >
        Delete
      </button>
    </div>
  );
}
