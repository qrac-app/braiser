'use client';

import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Textarea } from '~/components/ui/textarea';
import { cn } from '~/lib/utils';

interface Note {
  id: string;
  content: string;
  order: number;
}

interface NoteItemProps {
  note: Note;
  index: number;
  isDeleted: boolean;
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (content: string) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
}

export function NoteItem({
  note,
  isDeleted,
  isFirst,
  isLast,
  onUpdate,
  onMove,
  onDelete,
}: NoteItemProps) {
  return (
    <li
      className={cn(
        'flex items-start gap-2 p-2 border rounded-md',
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
      <Textarea
        value={note.content}
        onChange={(e) => onUpdate(e.target.value)}
        placeholder="Note"
        className="flex-1 min-h-10"
      />
      <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
        <TrashIcon className="h-4 w-4" />
      </Button>
    </li>
  );
}
