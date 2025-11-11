'use client';

import { api } from '@convex/_generated/api';
import { useAction, useMutation, useQuery } from 'convex/react';
import { Loader2Icon } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import {
  useImageDelete,
  useImageRename,
  useImageUpload,
  useImageUrls,
} from './recipe-images-hooks';
import { RecipeImagesEmpty } from './recipe-images-empty';
import { RecipeImagesGrid } from './recipe-images-grid';
import { RecipeImagesProgress } from './recipe-images-progress';
import { RecipeImagesUploadArea } from './recipe-images-upload-area';
import type { Id } from '@convex/_generated/dataModel';
import { Card, CardContent } from '~/components/ui/card';

interface RecipeImagesProps {
  recipeId: Id<'recipes'>;
}

export function RecipeImages({ recipeId }: RecipeImagesProps) {
  const images = useQuery(api.recipeImages.getRecipeImages, { recipeId });
  const recipe = useQuery(api.recipes.getRecipe, { recipeId });
  const addImage = useMutation(api.recipeImages.addRecipeImage);
  const deleteImage = useMutation(api.recipeImages.deleteRecipeImage);
  const updateImageFilename = useMutation(api.recipeImages.updateImageFilename);
  const setPrimaryImage = useMutation(api.recipeImages.setPrimaryImage);
  const getImageUrl = useAction(api.recipeImages.getImageUrl);

  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Use custom hooks for business logic
  const { imageUrls, removeImageUrl } = useImageUrls(images, getImageUrl);
  const { uploadProgresses, handleFileSelect } = useImageUpload(
    recipeId,
    addImage,
    images?.length,
  );
  const { handleDelete, ConfirmationDialog } = useImageDelete(
    deleteImage,
    removeImageUrl,
  );
  const { handleRename } = useImageRename(updateImageFilename);

  const handleSetPrimary = useCallback(
    async (imageId: Id<'recipeImages'>) => {
      try {
        await setPrimaryImage({ recipeId, imageId });
      } catch (error) {
        console.error('Failed to set primary image:', error);
      }
    },
    [recipeId, setPrimaryImage],
  );

  // Drag and drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.types.includes('Files')) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      if (e.dataTransfer.files.length > 0) {
        handleFileSelect(e.dataTransfer.files);
      }
    },
    [handleFileSelect],
  );

  const handleUploadClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  // Create a file input change handler that uses handleFileSelect
  const handleFileInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        handleFileSelect(e.target.files);
        // Reset input so same file can be selected again
        e.target.value = '';
      }
    },
    [handleFileSelect],
  );

  const isLoading = images === undefined;
  const hasImages = Boolean(images && images.length > 0);
  const canUploadMore = (images?.length || 0) < 10;

  return (
    <>
      <Card>
        <CardContent className="px-6">
          {/* Loading State */}
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-6 lg:flex-row">
                {/* Left: Upload Area */}
                {canUploadMore && (
                  <div className="shrink-0 lg:w-80">
                    <RecipeImagesUploadArea
                      onFileSelect={handleFileSelect}
                      isDragging={isDragging}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                    />
                  </div>
                )}

                {/* Right: Gallery Area */}
                <div className="flex-1 min-w-0">
                  {/* Upload Progress */}
                  <RecipeImagesProgress uploadProgresses={uploadProgresses} />

                  {/* Empty State or Image Grid */}
                  {hasImages ? (
                    <RecipeImagesGrid
                      images={images}
                      imageUrls={imageUrls}
                      primaryImageId={recipe?.primaryImageId}
                      onDelete={handleDelete}
                      onSetPrimary={handleSetPrimary}
                      onRename={handleRename}
                    />
                  ) : (
                    <RecipeImagesEmpty
                      isLoading={false}
                      hasImages={false}
                      canUploadMore={canUploadMore}
                      onUploadClick={handleUploadClick}
                    />
                  )}
                </div>
              </div>

              {/* Max Images Warning */}
              {!canUploadMore && hasImages && (
                <div className="mt-4 text-center text-sm text-muted-foreground">
                  Maximum of 10 images reached. Delete an image to upload more.
                </div>
              )}

              {/* Hidden file input for empty state upload button */}
              {!hasImages && (
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileInputChange}
                  className="hidden"
                />
              )}
            </>
          )}
        </CardContent>
      </Card>
      <ConfirmationDialog />
    </>
  );
}
