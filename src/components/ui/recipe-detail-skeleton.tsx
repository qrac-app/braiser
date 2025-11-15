import { Authenticated } from 'convex/react';
import { RecipePageLayout } from '~/components/recipes/recipe-page-layout';
import { Skeleton } from '~/components/ui/skeleton';

export function RecipeDetailSkeleton() {
  return (
    <Authenticated>
      <RecipePageLayout>
        <div className="flex-1 flex flex-col min-h-0 h-full px-4 pt-6 pb-1">
          {/* Header skeleton */}
          <div className="mb-6">
            <Skeleton className="h-10 w-64 mb-2" />
            <Skeleton className="h-5 w-48" />
          </div>

          {/* Tabs skeleton */}
          <div className="flex gap-2 mb-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-24" />
            ))}
          </div>

          {/* Content skeleton */}
          <div className="flex-1 space-y-4">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-4/6" />
            <div className="mt-6 space-y-3">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        </div>
      </RecipePageLayout>
    </Authenticated>
  );
}
