import { api } from '@convex/_generated/api';
import { nanoid } from 'nanoid';
import type { ConvexReactClient } from 'convex/react';
import type { Id } from '@convex/_generated/dataModel';

export interface UploadProgress {
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'success' | 'error';
  error?: string;
}

/**
 * Upload a file to R2 using presigned URL
 */
export async function uploadFileToR2(
  convex: ConvexReactClient,
  file: File,
  recipeId: Id<'recipes'>,
  onProgress?: (progress: number) => void,
): Promise<{
  r2Key: string;
  filename: string;
  contentType: string;
  size: number;
}> {
  // Generate unique R2 key
  const imageId = nanoid();
  const r2Key = `recipes/${recipeId}/${imageId}/${file.name}`;

  try {
    // Get presigned upload URL
    const uploadUrl = await convex.action(api.r2.generateUploadUrl, {
      r2Key,
      contentType: file.type || 'image/jpeg',
    });

    // Upload file to R2 using fetch
    const xhr = new XMLHttpRequest();

    return new Promise((resolve, reject) => {
      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && onProgress) {
          const progress = (e.loaded / e.total) * 100;
          onProgress(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({
            r2Key,
            filename: file.name,
            contentType: file.type || 'image/jpeg',
            size: file.size,
          });
        } else {
          const error = new Error(
            `Upload failed with status ${xhr.status}: ${xhr.statusText || 'Unknown error'}`,
          );
          console.error('[R2 Upload] Upload failed:', {
            status: xhr.status,
            statusText: xhr.statusText,
            responseText: xhr.responseText,
            r2Key,
            filename: file.name,
          });
          reject(error);
        }
      });

      xhr.addEventListener('error', (e) => {
        const error = new Error('Upload failed due to network error');
        console.error('[R2 Upload] Network error:', {
          error: e,
          r2Key,
          filename: file.name,
          uploadUrl: uploadUrl.substring(0, 50) + '...',
        });
        reject(error);
      });

      xhr.addEventListener('abort', () => {
        const error = new Error('Upload was aborted');
        console.error('[R2 Upload] Upload aborted:', {
          r2Key,
          filename: file.name,
        });
        reject(error);
      });

      xhr.addEventListener('timeout', () => {
        const error = new Error('Upload timed out');
        console.error('[R2 Upload] Upload timeout:', {
          r2Key,
          filename: file.name,
        });
        reject(error);
      });

      xhr.open('PUT', uploadUrl);
      xhr.setRequestHeader('Content-Type', file.type || 'image/jpeg');
      xhr.send(file);
    });
  } catch (error) {
    console.error('[R2 Upload] Error getting presigned URL or uploading:', {
      error,
      errorMessage: error instanceof Error ? error.message : String(error),
      errorStack: error instanceof Error ? error.stack : undefined,
      r2Key,
      filename: file.name,
      recipeId,
    });
    throw error;
  }
}

/**
 * Upload multiple files with progress tracking
 */
export async function uploadFilesToR2(
  convex: ConvexReactClient,
  files: Array<File>,
  recipeId: Id<'recipes'>,
  onProgress?: (progresses: Array<UploadProgress>) => void,
): Promise<
  Array<{ r2Key: string; filename: string; contentType: string; size: number }>
> {
  const progresses: Array<UploadProgress> = files.map((file) => ({
    file,
    progress: 0,
    status: 'pending',
  }));

  const results: Array<{
    r2Key: string;
    filename: string;
    contentType: string;
    size: number;
  }> = [];

  const failures: Array<{ filename: string; error: string }> = [];

  // Upload files sequentially to avoid overwhelming the server
  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    const progressIndex = i;

    try {
      progresses[progressIndex].status = 'uploading';
      if (onProgress) {
        onProgress([...progresses]);
      }

      const result = await uploadFileToR2(
        convex,
        file,
        recipeId,
        (progress) => {
          progresses[progressIndex].progress = progress;
          if (onProgress) {
            onProgress([...progresses]);
          }
        },
      );

      progresses[progressIndex].status = 'success';
      progresses[progressIndex].progress = 100;
      results.push(result);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Upload failed';
      const errorDetails = {
        error,
        errorMessage,
        errorStack: error instanceof Error ? error.stack : undefined,
        filename: file.name,
        fileSize: file.size,
        fileType: file.type,
        progressIndex,
      };

      console.error(
        `[R2 Upload] File ${i + 1}/${files.length} upload failed:`,
        errorDetails,
      );

      progresses[progressIndex].status = 'error';
      progresses[progressIndex].error = errorMessage;
      failures.push({ filename: file.name, error: errorMessage });
      // Continue with other files even if one fails
    }

    if (onProgress) {
      onProgress([...progresses]);
    }
  }

  // If any uploads failed, throw an error to prevent silent failures
  if (failures.length > 0) {
    const failureMessages = failures
      .map((f) => `${f.filename}: ${f.error}`)
      .join('; ');
    const errorMessage =
      failures.length === files.length
        ? `All uploads failed: ${failureMessages}`
        : `${failures.length} of ${files.length} upload(s) failed: ${failureMessages}`;
    throw new Error(errorMessage);
  }

  return results;
}
