'use client';

import { useState } from 'react';
import { cn } from '~/lib/utils';

interface ImageProps
  extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | null | undefined;
  alt: string;
  fallback?: string;
  showFallbackOnError?: boolean;
  /**
   * If true, shows a loading skeleton instead of fallback when src is undefined.
   * If false, shows fallback immediately when src is undefined.
   * Default: true (show skeleton while loading)
   */
  showLoadingState?: boolean;
}

export function Image({
  src,
  alt,
  fallback = '/soup.svg',
  showFallbackOnError = true,
  showLoadingState = true,
  className,
  onLoad,
  onError,
  ...props
}: ImageProps) {
  const [isImageLoading, setIsImageLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    setIsImageLoading(false);
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    setIsImageLoading(false);
    if (showFallbackOnError) {
      setHasError(true);
    }
    onError?.(e);
  };

  // Show loading skeleton when src is undefined and showLoadingState is true
  if (src === undefined && showLoadingState) {
    return (
      <div
        className={cn('bg-muted animate-pulse', className)}
        aria-label={`Loading ${alt}`}
      />
    );
  }

  // Show fallback if src is null (no image) or error occurred
  if (src === null || (hasError && showFallbackOnError)) {
    return (
      <div
        className={cn('flex items-center justify-center bg-muted', className)}
      >
        <img src={fallback} alt={alt} className="h-16 w-16" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={cn(
        className,
        isImageLoading && 'opacity-0 transition-opacity duration-200',
        !isImageLoading && 'opacity-100 transition-opacity duration-200',
      )}
      onLoad={handleLoad}
      onError={handleError}
      loading="lazy"
      {...props}
    />
  );
}
