'use node';

import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v } from 'convex/values';
import { action, internalAction } from './_generated/server';

// Initialize S3 client for Cloudflare R2
function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const endpoint = process.env.R2_ENDPOINT;
  const bucketName = process.env.R2_BUCKET_NAME;

  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !endpoint ||
    !bucketName
  ) {
    throw new Error(
      'Missing R2 configuration. Please set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_ENDPOINT, and R2_BUCKET_NAME environment variables.',
    );
  }

  return new S3Client({
    region: 'auto',
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

/**
 * Generate a presigned URL for uploading an image to R2
 */
export const generateUploadUrl = action({
  args: {
    r2Key: v.string(),
    contentType: v.string(),
  },
  returns: v.string(),
  handler: async (_ctx, args) => {
    try {
      const client = getR2Client();
      const bucketName = process.env.R2_BUCKET_NAME!;

      const command = new PutObjectCommand({
        Bucket: bucketName,
        Key: args.r2Key,
        ContentType: args.contentType,
      });

      // Generate presigned URL valid for 1 hour
      const url = await getSignedUrl(client, command, { expiresIn: 3600 });

      return url;
    } catch (error) {
      console.error('[R2] Error generating upload URL:', {
        error,
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? error.stack : undefined,
        r2Key: args.r2Key,
        contentType: args.contentType,
        hasBucketName: !!process.env.R2_BUCKET_NAME,
        hasClient: !!getR2Client,
      });
      throw error;
    }
  },
});

/**
 * Generate a presigned URL for downloading/viewing an image from R2
 */
export const generateDownloadUrl = action({
  args: {
    r2Key: v.string(),
  },
  returns: v.string(),
  handler: async (_ctx, args) => {
    const client = getR2Client();
    const bucketName = process.env.R2_BUCKET_NAME!;

    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: args.r2Key,
    });

    // Generate presigned URL valid for 1 hour
    const url = await getSignedUrl(client, command, { expiresIn: 3600 });

    return url;
  },
});

/**
 * Delete an image from R2 (internal action)
 */
export const deleteImage = internalAction({
  args: {
    r2Key: v.string(),
  },
  returns: v.null(),
  handler: async (_ctx, args) => {
    const client = getR2Client();
    const bucketName = process.env.R2_BUCKET_NAME!;

    const command = new DeleteObjectCommand({
      Bucket: bucketName,
      Key: args.r2Key,
    });

    await client.send(command);

    return null;
  },
});
