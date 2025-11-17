'use client';

import type { UploadProgress } from '~/lib/r2-upload';

interface RecipeImagesProgressProps {
  uploadProgresses: Array<UploadProgress>;
}

export function RecipeImagesProgress({
  uploadProgresses,
}: RecipeImagesProgressProps) {
  if (uploadProgresses.length === 0) {
    return null;
  }

  return (
    <div className="mb-4 space-y-2">
      {uploadProgresses.map((progress, index) => (
        <div key={index} className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="truncate">{progress.file.name}</span>
            <span className="text-muted-foreground">
              {progress.status === 'uploading' &&
                `${Math.round(progress.progress)}%`}
              {progress.status === 'success' && 'Complete'}
              {progress.status === 'error' && 'Failed'}
            </span>
          </div>
          {progress.status === 'uploading' && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary transition-all"
                style={{ width: `${progress.progress}%` }}
              />
            </div>
          )}
          {progress.status === 'error' && progress.error && (
            <p className="text-xs text-destructive">{progress.error}</p>
          )}
        </div>
      ))}
    </div>
  );
}
