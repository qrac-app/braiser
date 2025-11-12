'use client';

import { useConvex } from 'convex/react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useConfirmation } from './use-confirmation';
import type { Doc, Id } from '@convex/_generated/dataModel';
import type { UploadProgress } from '~/lib/r2-upload';
import { uploadFilesToR2 } from '~/lib/r2-upload';

/**
 * Hook to manage image URL loading and caching
 */
export function useImageUrls(
  images: Array<Doc<'recipeImages'>> | undefined,
  getImageUrl: (args: {
    imageId: Id<'recipeImages'>;
  }) => Promise<string | null>,
) {
  const [imageUrls, setImageUrls] = useState<Map<Id<'recipeImages'>, string>>(
    new Map(),
  );

  useEffect(() => {
    if (!images) {
      setImageUrls(new Map());
      return;
    }

    let cancelled = false;

    const loadUrls = async () => {
      const urlMap = new Map<Id<'recipeImages'>, string>();
      for (const image of images) {
        if (cancelled) {
          return;
        }
        try {
          const url = await getImageUrl({ imageId: image._id });
          // The lint error is a false positive because it doesn't account for cancelled being set in the cleanup function
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
          if (cancelled) {
            return;
          }
          if (url) {
            urlMap.set(image._id, url);
          }
        } catch (error) {
          console.error('Failed to load image URL:', error);
        }
      }
      if (!cancelled) {
        setImageUrls(urlMap);
      }
    };

    loadUrls();

    return () => {
      cancelled = true;
    };
  }, [images, getImageUrl]);

  const removeImageUrl = useCallback((imageId: Id<'recipeImages'>) => {
    setImageUrls((prev) => {
      const next = new Map(prev);
      next.delete(imageId);
      return next;
    });
  }, []);

  return { imageUrls, removeImageUrl };
}

/**
 * Hook to handle image upload logic
 */
export function useImageUpload(
  recipeId: Id<'recipes'>,
  addImage: (args: {
    recipeId: Id<'recipes'>;
    r2Key: string;
    filename: string;
    contentType: string;
    size: number;
  }) => Promise<unknown>,
  currentImageCount: number | undefined,
) {
  const convex = useConvex();
  const [uploadProgresses, setUploadProgresses] = useState<
    Array<UploadProgress>
  >([]);

  const handleFileSelect = useCallback(
    async (files: FileList | Array<File>) => {
      const fileArray = Array.from(files).filter((file) =>
        file.type.startsWith('image/'),
      );

      if (fileArray.length === 0) {
        toast.error('Please select image files');
        return;
      }

      // Check image limit
      const currentCount = currentImageCount || 0;
      const remainingSlots = 10 - currentCount;
      if (fileArray.length > remainingSlots) {
        toast.error(
          `Maximum of 10 images per recipe. You can add ${remainingSlots} more.`,
        );
        return;
      }

      const selectedFiles = fileArray.slice(0, remainingSlots);

      // Initialize upload progress
      const progresses: Array<UploadProgress> = selectedFiles.map((file) => ({
        file,
        progress: 0,
        status: 'pending',
      }));
      setUploadProgresses(progresses);

      try {
        let finalProgresses: Array<UploadProgress> = progresses;

        // Upload files to R2
        const results = await uploadFilesToR2(
          convex,
          selectedFiles,
          recipeId,
          (progs) => {
            finalProgresses = progs;
            setUploadProgresses([...progs]);
          },
        );

        // Check if there were any errors
        const hasErrors = finalProgresses.some((p) => p.status === 'error');
        const successCount = results.length;

        if (hasErrors && successCount === 0) {
          // All uploads failed
          const errorMessages = finalProgresses
            .filter((p) => p.status === 'error' && p.error)
            .map((p) => p.error)
            .join(', ');
          toast.error(
            `Failed to upload images: ${errorMessages || 'Unknown error'}`,
          );
          setUploadProgresses([]);
          return;
        }

        if (hasErrors) {
          // Some uploads failed
          toast.warning(
            `Uploaded ${successCount} of ${selectedFiles.length} image(s). Some uploads failed.`,
          );
        } else if (successCount > 0) {
          toast.success(`Successfully uploaded ${successCount} image(s)`);
        } else {
          // No successful uploads but no errors either (shouldn't happen, but handle it)
          toast.error('No images were uploaded');
          setUploadProgresses([]);
          return;
        }

        // Add image metadata to database only for successful uploads
        for (const result of results) {
          await addImage({
            recipeId,
            r2Key: result.r2Key,
            filename: result.filename,
            contentType: result.contentType,
            size: result.size,
          });
        }

        setUploadProgresses([]);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : 'Failed to upload images',
        );
        setUploadProgresses([]);
      }
    },
    [convex, recipeId, addImage, currentImageCount],
  );

  return { uploadProgresses, handleFileSelect };
}

/**
 * Hook to handle image deletion
 */
export function useImageDelete(
  deleteImage: (args: { imageId: Id<'recipeImages'> }) => Promise<unknown>,
  onDeleteSuccess?: (imageId: Id<'recipeImages'>) => void,
) {
  const { confirm, ConfirmationDialog } = useConfirmation();

  const handleDelete = useCallback(
    (imageId: Id<'recipeImages'>) => {
      confirm(
        'Are you sure you want to delete this image? This action cannot be undone.',
        async () => {
          try {
            await deleteImage({ imageId });
            toast.success('Image deleted');
            onDeleteSuccess?.(imageId);
          } catch (error) {
            toast.error(
              error instanceof Error ? error.message : 'Failed to delete image',
            );
          }
        },
        {
          title: 'Delete Image',
          confirmText: 'Delete',
          cancelText: 'Cancel',
          variant: 'destructive',
        },
      );
    },
    [deleteImage, onDeleteSuccess, confirm],
  );

  return { handleDelete, ConfirmationDialog };
}

/**
 * Hook to handle image filename renaming
 */
export function useImageRename(
  updateImageFilename: (args: {
    imageId: Id<'recipeImages'>;
    filename: string;
  }) => Promise<unknown>,
) {
  const handleRename = useCallback(
    async (imageId: Id<'recipeImages'>, filename: string) => {
      const trimmedFilename = filename.trim();

      if (trimmedFilename.length === 0) {
        toast.error('Filename cannot be empty');
        return;
      }

      if (trimmedFilename.length > 255) {
        toast.error('Filename must be 255 characters or less');
        return;
      }

      try {
        await updateImageFilename({ imageId, filename: trimmedFilename });
        toast.success('Filename updated');
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : 'Failed to update filename',
        );
        throw error; // Re-throw so component can handle it
      }
    },
    [updateImageFilename],
  );

  return { handleRename };
}
