'use client';

import { Loader2Icon, StarIcon, Trash2Icon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Doc, Id } from '@convex/_generated/dataModel';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card } from '~/components/ui/card';
import { Image } from '~/components/ui/image';
import { Input } from '~/components/ui/input';

interface RecipeImagesItemProps {
  image: Doc<'recipeImages'>;
  imageUrl: string | undefined;
  isPrimary: boolean;
  onDelete: (imageId: Id<'recipeImages'>) => void;
  onSetPrimary: (imageId: Id<'recipeImages'>) => void;
  onRename: (imageId: Id<'recipeImages'>, filename: string) => void;
  onClick?: () => void;
}

export function RecipeImagesItem({
  image,
  imageUrl,
  isPrimary,
  onDelete,
  onSetPrimary,
  onRename,
  onClick,
}: RecipeImagesItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedFilename, setEditedFilename] = useState(image.filename);
  const [isSaving, setIsSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Update editedFilename when image.filename changes (e.g., after rename)
  useEffect(() => {
    setEditedFilename(image.filename);
  }, [image.filename]);

  // Focus input when entering edit mode
  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleStartEdit = () => {
    setIsEditing(true);
    setEditedFilename(image.filename);
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditedFilename(image.filename);
  };

  const handleSave = async () => {
    const trimmed = editedFilename.trim();
    if (trimmed === image.filename) {
      setIsEditing(false);
      return;
    }

    if (trimmed.length === 0) {
      return; // Validation will be handled by the hook
    }

    setIsSaving(true);
    try {
      await onRename(image._id, trimmed);
      setIsEditing(false);
    } catch (error) {
      // Error is handled by the hook, but we keep editing mode open
    } finally {
      setIsSaving(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCancel();
    }
  };

  return (
    <Card className="group relative overflow-hidden">
      <div
        className="aspect-square overflow-hidden bg-muted relative cursor-pointer"
        onClick={onClick}
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={image.filename}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            showFallbackOnError={false}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
          </div>
        )}
        {/* Primary Image Badge */}
        {isPrimary && (
          <div className="absolute left-2 top-2">
            <Badge className="bg-primary text-primary-foreground">
              <StarIcon className="size-3 mr-1 fill-current" />
              Primary
            </Badge>
          </div>
        )}
        {/* Action Buttons */}
        <div className="absolute right-2 top-2 flex gap-2 opacity-0 transition-opacity group-hover:opacity-100">
          {!isPrimary && (
            <Button
              variant="secondary"
              size="icon"
              className="size-8"
              onClick={(e) => {
                e.stopPropagation();
                onSetPrimary(image._id);
              }}
              title="Set as primary image"
            >
              <StarIcon className="size-4" />
            </Button>
          )}
          <Button
            variant="destructive"
            size="icon"
            className="size-8"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(image._id);
            }}
            title="Delete image"
          >
            <Trash2Icon className="size-4" />
          </Button>
        </div>
      </div>
      <div className="px-3 py-2">
        {isEditing ? (
          <Input
            ref={inputRef}
            value={editedFilename}
            onChange={(e) => setEditedFilename(e.target.value)}
            onKeyDown={handleKeyDown}
            onBlur={handleSave}
            disabled={isSaving}
            className="h-7 text-xs"
            placeholder="Filename"
          />
        ) : (
          <p
            className="truncate text-xs text-muted-foreground cursor-pointer hover:text-foreground transition-colors"
            onClick={handleStartEdit}
            title="Click to rename"
          >
            {image.filename}
          </p>
        )}
      </div>
    </Card>
  );
}
