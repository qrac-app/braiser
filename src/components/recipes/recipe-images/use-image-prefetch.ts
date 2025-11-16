'use client';

import { useEffect } from 'react';

/**
 * Hook to prefetch images using link rel="prefetch"
 * This ensures images are in the browser cache before they're needed
 */
export function useImagePrefetch(urls: Array<string | null | undefined>) {
  useEffect(() => {
    const links: Array<HTMLLinkElement> = [];

    urls.forEach((url) => {
      if (!url) return;

      // Check if link already exists
      const existingLink = document.querySelector(
        `link[rel="prefetch"][href="${url}"]`,
      );
      if (existingLink) return;

      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.as = 'image';
      link.href = url;
      document.head.appendChild(link);
      links.push(link);
    });

    // Cleanup: remove prefetch links when component unmounts
    return () => {
      links.forEach((link) => {
        if (link.parentNode) {
          link.parentNode.removeChild(link);
        }
      });
    };
  }, [urls]);
}
