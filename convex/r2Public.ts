/**
 * Public R2 URL utilities
 * This file is separate from r2.ts because it needs to be importable
 * in queries (not just actions), and r2.ts is marked as 'use node'
 */

/**
 * Get the public R2 domain for constructing direct URLs
 * Uses R2_PUBLIC_DOMAIN if set, otherwise defaults to {bucket-name}.r2.dev
 * Strips any protocol prefix (https:// or http://) from the domain
 */
function getPublicR2Domain(): string {
  const publicDomain = process.env.R2_PUBLIC_DOMAIN;
  if (publicDomain) {
    // Strip protocol if present
    return publicDomain.replace(/^https?:\/\//, '');
  }
  const bucketName = process.env.R2_BUCKET_NAME;
  if (!bucketName) {
    throw new Error('R2_BUCKET_NAME must be set to construct public URLs');
  }
  return `${bucketName}.r2.dev`;
}

/**
 * Construct a public URL for an R2 object
 * This can be used directly without presigned URLs when the bucket is public
 */
export function getPublicR2Url(r2Key: string): string {
  const domain = getPublicR2Domain();
  // Ensure r2Key doesn't start with a slash
  const normalizedKey = r2Key.startsWith('/') ? r2Key.slice(1) : r2Key;
  return `https://${domain}/${normalizedKey}`;
}
