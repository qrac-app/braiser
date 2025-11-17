'use client';

import { useEffect, useState } from 'react';
import type { Doc, Id } from '@convex/_generated/dataModel';
import type { CarouselApi } from '~/components/ui/carousel';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '~/components/ui/carousel';
import { Dialog, DialogContent } from '~/components/ui/dialog';

interface RecipeImagesGalleryProps {
  images: Array<Doc<'recipeImages'>>;
  imageUrls: Map<Id<'recipeImages'>, string>;
  open: boolean;
  initialIndex: number;
  onOpenChange: (open: boolean) => void;
}

export function RecipeImagesGallery({
  images,
  imageUrls,
  open,
  initialIndex,
  onOpenChange,
}: RecipeImagesGalleryProps) {
  const [api, setApi] = useState<CarouselApi>();

  // Navigate to initial index when gallery opens
  useEffect(() => {
    if (!api || !open) return;
    api.scrollTo(initialIndex);
  }, [api, initialIndex, open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-7xl w-full h-[90vh] p-0 gap-0 overflow-hidden"
        showCloseButton
      >
        <Carousel setApi={setApi} className="w-full h-full">
          <CarouselContent className="h-full">
            {images.map((image) => {
              const imageUrl = imageUrls.get(image._id);
              return (
                <CarouselItem key={image._id} className="h-full">
                  <div className="flex h-full w-full items-center justify-center p-4 box-border">
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={image.filename}
                        className="max-h-full max-w-full object-contain rounded-lg"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <p className="text-muted-foreground">
                          Loading image...
                        </p>
                      </div>
                    )}
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>
          <CarouselPrevious className="left-4" />
          <CarouselNext className="right-4" />
        </Carousel>
      </DialogContent>
    </Dialog>
  );
}
