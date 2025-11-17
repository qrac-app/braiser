'use client';

import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';
import { cn } from '~/lib/utils';

interface Step {
  id: string;
  content: string;
  order: number;
}

interface StepItemProps {
  step: Step;
  index: number;
  isDeleted: boolean;
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (content: string) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
}

export function StepItem({
  step,
  index,
  isDeleted,
  isFirst,
  isLast,
  onUpdate,
  onMove,
  onDelete,
}: StepItemProps) {
  return (
    <li
      className={cn(
        'flex gap-4 p-2 border rounded-md',
        isDeleted && 'opacity-50 line-through',
      )}
    >
      <div className="flex gap-1 mt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onMove('up')}
          disabled={isFirst}
        >
          <ArrowUpIcon className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onMove('down')}
          disabled={isLast}
        >
          <ArrowDownIcon className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex-1 flex gap-2">
        <span className="font-semibold text-muted-foreground shrink-0">
          {index + 1}.
        </span>
        <Textarea
          value={step.content}
          onChange={(e) => onUpdate(e.target.value)}
          placeholder={`Step ${index + 1}`}
          className="flex-1 min-h-10"
        />
        <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
          <TrashIcon className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
}
