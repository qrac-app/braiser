'use client';

import { ImageIcon, UploadIcon } from 'lucide-react';
import { Button } from '~/components/ui/button';

interface RecipeImagesEmptyProps {
  isLoading: boolean;
  hasImages: boolean;
  canUploadMore: boolean;
  onUploadClick: () => void;
}

export function RecipeImagesEmpty({
  isLoading,
  hasImages,
  canUploadMore,
  onUploadClick,
}: RecipeImagesEmptyProps) {
  // Loading state is handled in parent component
  if (isLoading) {
    return null;
  }

  // Empty State
  if (!hasImages) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <ImageIcon className="mb-4 size-12 text-muted-foreground" />
        <p className="text-muted-foreground">No images uploaded yet</p>
        {canUploadMore && (
          <Button variant="outline" className="mt-4" onClick={onUploadClick}>
            <UploadIcon className="mr-2 size-4" />
            Upload Images
          </Button>
        )}
      </div>
    );
  }

  // Max Images Warning is handled in parent component
  return null;
}
