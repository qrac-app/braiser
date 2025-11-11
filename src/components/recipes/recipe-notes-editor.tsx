'use client';

import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon } from 'lucide-react';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { Textarea } from '~/components/ui/textarea';
import { cn } from '~/lib/utils';

interface Note {
  id: string;
  content: string;
  order: number;
}

interface RecipeNotesEditorProps {
  recipeId: Id<'recipes'>;
  currentVersionId: Id<'recipeVersions'> | undefined;
  notes: Array<Note> | undefined;
  onSave: () => void;
}

export function RecipeNotesEditor({
  recipeId,
  currentVersionId,
  notes: initialNotes,
  onSave,
}: RecipeNotesEditorProps) {
  const [notes, setNotes] = useState<Array<Note>>(initialNotes || []);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  const handleAddNote = () => {
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random()}`,
      content: '',
      order: (notes.length + 1) * 100,
    };
    setNotes([...notes, newNote]);
  };

  const handleUpdateNote = (id: string, content: string) => {
    setNotes(
      notes.map((note) => (note.id === id ? { ...note, content } : note)),
    );
  };

  const handleDeleteNote = (id: string) => {
    if (deletedIds.has(id)) {
      // Undelete
      const newDeleted = new Set(deletedIds);
      newDeleted.delete(id);
      setDeletedIds(newDeleted);
    } else {
      // Mark for deletion
      setDeletedIds(new Set([...deletedIds, id]));
    }
  };

  const handleMoveNote = (id: string, direction: 'up' | 'down') => {
    const index = notes.findIndex((note) => note.id === id);
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === notes.length - 1)
    ) {
      return;
    }
    const newNotes = [...notes];
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    [newNotes[index], newNotes[newIndex]] = [
      newNotes[newIndex],
      newNotes[index],
    ];
    // Recalculate orders
    newNotes.forEach((note, idx) => {
      note.order = (idx + 1) * 100;
    });
    setNotes(newNotes);
  };

  const handleCancel = () => {
    setNotes(initialNotes || []);
    setDeletedIds(new Set());
    onSave();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) return;

    // Filter out deleted notes and empty ones
    const validNotes = notes
      .filter((note) => !deletedIds.has(note.id) && note.content.trim())
      .map((note, idx) => ({
        ...note,
        order: (idx + 1) * 100,
      }));

    setIsSaving(true);
    try {
      await updateRecipeVersion({
        recipeId,
        ingredients: currentVersion.ingredients,
        steps: currentVersion.steps,
        notes: validNotes.length > 0 ? validNotes : undefined,
        metadata: currentVersion.metadata,
      });
      onSave();
    } catch (error) {
      console.error('Failed to save notes:', error);
    } finally {
      setIsSaving(false);
    }
  };

  const visibleNotes = notes.filter((note) => !deletedIds.has(note.id));
  const deletedNotes = notes.filter((note) => deletedIds.has(note.id));

  return (
    <div className="space-y-4">
      <CardHeader className="px-0">
        <div className="flex items-center justify-between">
          <CardTitle>Notes</CardTitle>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleAddNote}>
              <PlusIcon className="h-4 w-4 mr-1" />
              Add Note
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCancel}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSave}
              disabled={isSaving}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <ul className="space-y-2">
        {visibleNotes.map((note, index) => (
          <li
            key={note.id}
            className={cn(
              'flex items-start gap-2 p-2 border rounded-md',
              deletedIds.has(note.id) && 'opacity-50 line-through',
            )}
          >
            <div className="flex gap-1 mt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleMoveNote(note.id, 'up')}
                disabled={index === 0}
              >
                <ArrowUpIcon className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleMoveNote(note.id, 'down')}
                disabled={index === visibleNotes.length - 1}
              >
                <ArrowDownIcon className="h-4 w-4" />
              </Button>
            </div>
            <Textarea
              value={note.content}
              onChange={(e) => handleUpdateNote(note.id, e.target.value)}
              placeholder="Note"
              className="flex-1 min-h-10"
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => handleDeleteNote(note.id)}
            >
              <TrashIcon className="h-4 w-4" />
            </Button>
          </li>
        ))}
      </ul>

      {deletedNotes.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            Deleted (will be removed on save):
          </p>
          <ul className="space-y-1">
            {deletedNotes.map((note) => (
              <li
                key={note.id}
                className="flex items-start gap-2 p-2 border rounded-md opacity-50 line-through"
              >
                <span className="flex-1 whitespace-pre-wrap">
                  {note.content}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteNote(note.id)}
                >
                  <TrashIcon className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {notes.length === 0 && (
        <p className="text-sm text-muted-foreground text-center py-4">
          No notes yet. Click "Add Note" to get started.
        </p>
      )}
    </div>
  );
}
