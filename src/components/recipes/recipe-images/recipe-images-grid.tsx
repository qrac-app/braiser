'use client';

import { useState } from 'react';
import { RecipeImagesItem } from './recipe-images-item';
import { RecipeImagesGallery } from './recipe-images-gallery';
import type { Doc, Id } from '@convex/_generated/dataModel';

interface RecipeImagesGridProps {
  images: Array<Doc<'recipeImages'>>;
  imageUrls: Map<Id<'recipeImages'>, string>;
  primaryImageId?: Id<'recipeImages'>;
  onDelete: (imageId: Id<'recipeImages'>) => void;
  onSetPrimary: (imageId: Id<'recipeImages'>) => void;
  onRename: (imageId: Id<'recipeImages'>, filename: string) => void;
}

export function RecipeImagesGrid({
  images,
  imageUrls,
  primaryImageId,
  onDelete,
  onSetPrimary,
  onRename,
}: RecipeImagesGridProps) {
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const handleImageClick = (index: number) => {
    setSelectedIndex(index);
    setGalleryOpen(true);
  };

  return (
    <>
      <div className="overflow-x-auto pb-2">
        <div className="flex gap-4">
          {images.map((image, index) => (
            <div key={image._id} className="shrink-0 w-48">
              <RecipeImagesItem
                image={image}
                imageUrl={imageUrls.get(image._id)}
                isPrimary={primaryImageId === image._id}
                onDelete={onDelete}
                onSetPrimary={onSetPrimary}
                onRename={onRename}
                onClick={() => handleImageClick(index)}
              />
            </div>
          ))}
        </div>
      </div>
      <RecipeImagesGallery
        images={images}
        imageUrls={imageUrls}
        open={galleryOpen}
        initialIndex={selectedIndex}
        onOpenChange={setGalleryOpen}
      />
    </>
  );
}
