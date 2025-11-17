'use client';

import { UploadIcon } from 'lucide-react';
import { useCallback, useRef } from 'react';
import { Card, CardContent } from '~/components/ui/card';
import { cn } from '~/lib/utils';

interface RecipeImagesUploadAreaProps {
  onFileSelect: (files: FileList | Array<File>) => void;
  isDragging: boolean;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
}

export function RecipeImagesUploadArea({
  onFileSelect,
  isDragging,
  onDragOver,
  onDragLeave,
  onDrop,
}: RecipeImagesUploadAreaProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        onFileSelect(e.target.files);
        // Reset input so same file can be selected again
        e.target.value = '';
      }
    },
    [onFileSelect],
  );

  return (
    <Card
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'border-2 border-dashed transition-colors h-full',
        isDragging
          ? 'border-primary bg-primary/5'
          : 'border-muted-foreground/25 hover:border-muted-foreground/50',
      )}
    >
      <CardContent className="flex flex-col items-center justify-center py-8">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileInputChange}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="rounded-full bg-muted p-4">
            <UploadIcon className="size-6 text-muted-foreground" />
          </div>
          <div>
            <p className="text-sm font-medium">
              Drag and drop images here, or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-primary underline underline-offset-4 hover:text-primary/80"
              >
                browse
              </button>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Maximum 10 images per recipe
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
