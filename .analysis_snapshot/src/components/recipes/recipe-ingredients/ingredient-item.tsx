'use client';

import { ArrowDownIcon, ArrowUpIcon, EditIcon, TrashIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { cn } from '~/lib/utils';

interface Ingredient {
  id: string;
  name: string;
  amount?: string;
  unit?: string;
  order: number;
}

interface IngredientItemProps {
  ingredient: Ingredient;
  index: number;
  isEditing: boolean;
  isDeleted: boolean;
  isFirst: boolean;
  isLast: boolean;
  onUpdate: (field: 'name' | 'amount' | 'unit', value: string) => void;
  onMove: (direction: 'up' | 'down') => void;
  onDelete: () => void;
  onStartEdit: () => void;
  onStopEdit: () => void;
}

export function IngredientItem({
  ingredient,
  isEditing,
  isDeleted,
  isFirst,
  isLast,
  onUpdate,
  onMove,
  onDelete,
  onStartEdit,
  onStopEdit,
}: IngredientItemProps) {
  return (
    <li
      className={cn(
        'flex items-start gap-2 p-2 border rounded-md',
        isEditing && 'bg-muted',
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
      {isEditing ? (
        <div className="flex-1 grid grid-cols-3 gap-2">
          <Input
            placeholder="Amount"
            value={ingredient.amount || ''}
            onChange={(e) => onUpdate('amount', e.target.value)}
            autoFocus
          />
          <Input
            placeholder="Unit"
            value={ingredient.unit || ''}
            onChange={(e) => onUpdate('unit', e.target.value)}
          />
          <div className="flex gap-2">
            <Input
              placeholder="Name"
              value={ingredient.name}
              onChange={(e) => onUpdate('name', e.target.value)}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onStopEdit}
            >
              Done
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex gap-2 items-center">
          <span className="flex-1">
            {ingredient.amount || ''}
            {ingredient.amount && ingredient.unit ? ' ' : ''}
            {ingredient.unit || ''}
            {(ingredient.amount || ingredient.unit) && ingredient.name
              ? ' '
              : ''}
            {ingredient.name || 'Click to edit'}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={onStartEdit}>
            <EditIcon className="h-4 w-4" />
          </Button>
        </div>
      )}
      <Button type="button" variant="ghost" size="sm" onClick={onDelete}>
        <TrashIcon className="h-4 w-4" />
      </Button>
    </li>
  );
}
