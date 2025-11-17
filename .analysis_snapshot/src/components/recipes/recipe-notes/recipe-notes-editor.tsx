'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@convex/_generated/api';
import { PlusIcon, TrashIcon } from 'lucide-react';
import { toast } from 'sonner';
import { NoteItem } from './note-item';
import type { Id } from '@convex/_generated/dataModel';
import { Button } from '~/components/ui/button';
import { CardHeader, CardTitle } from '~/components/ui/card';
import { getErrorMessage } from '~/lib/error-utils';

interface Note {
  id: string;
  content: string;
  order: number;
}

interface RecipeNotesEditorProps {
  recipeId: Id<'recipes'>;
  currentVersionId: Id<'recipeVersions'> | undefined;
  notes: Array<Note> | undefined;
  onComplete: () => void;
}

export function RecipeNotesEditor({
  recipeId,
  currentVersionId,
  notes: initialNotes,
  onComplete,
}: RecipeNotesEditorProps) {
  // Clone notes to avoid mutating the prop
  const cloneNotes = (notes: Array<Note> | undefined) =>
    (notes || []).map((n) => ({ ...n }));

  const [notes, setNotes] = useState<Array<Note>>(() =>
    cloneNotes(initialNotes),
  );
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [isSaving, setIsSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const updateRecipeVersion = useMutation(api.recipes.updateRecipeVersion);
  const currentVersion = useQuery(api.recipes.getCurrentVersion, { recipeId });

  // Reset state when initialNotes prop changes (only if not dirty)
  useEffect(() => {
    if (!isDirty) {
      setNotes(cloneNotes(initialNotes));
      setDeletedIds(new Set());
    }
  }, [initialNotes, isDirty]);

  const handleAddNote = () => {
    const newNote: Note = {
      id: `note-${Date.now()}-${Math.random()}`,
      content: '',
      order: (notes.length + 1) * 100,
    };
    setNotes([...notes, newNote]);
    setIsDirty(true);
  };

  const handleUpdateNote = (id: string, content: string) => {
    setNotes(
      notes.map((note) => (note.id === id ? { ...note, content } : note)),
    );
    setIsDirty(true);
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
    setIsDirty(true);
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
    // Recalculate orders - create new objects instead of mutating
    const reorderedNotes = newNotes.map((note, idx) => ({
      ...note,
      order: (idx + 1) * 100,
    }));
    setNotes(reorderedNotes);
    setIsDirty(true);
  };

  const handleCancel = () => {
    setNotes(cloneNotes(initialNotes));
    setDeletedIds(new Set());
    setIsDirty(false);
    onComplete();
  };

  const handleSave = async () => {
    if (!currentVersion || !currentVersionId) {
      toast.warning('Cannot save notes', {
        description:
          "This recipe doesn't have a version yet. Please wait for the recipe to load or add ingredients first.",
      });
      return;
    }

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
      setIsDirty(false);
      onComplete();
    } catch (error) {
      console.error('Failed to save notes:', error);
      toast.error('Failed to save notes', {
        description: getErrorMessage(
          error instanceof Error ? error : new Error(String(error)),
        ),
      });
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
              disabled={isSaving || !currentVersion || !currentVersionId}
            >
              {isSaving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </div>
      </CardHeader>

      <ul className="space-y-2">
        {visibleNotes.map((note, index) => (
          <NoteItem
            key={note.id}
            note={note}
            index={index}
            isDeleted={deletedIds.has(note.id)}
            isFirst={index === 0}
            isLast={index === visibleNotes.length - 1}
            onUpdate={(content) => handleUpdateNote(note.id, content)}
            onMove={(direction) => handleMoveNote(note.id, direction)}
            onDelete={() => handleDeleteNote(note.id)}
          />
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
