import { api } from '@convex/_generated/api';
import { useNavigate } from '@tanstack/react-router';
import { useAction, useQuery } from 'convex/react';
import { SearchIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Id } from '@convex/_generated/dataModel';
import {
  Command,
  CommandEmpty,
  CommandItem,
  CommandList,
} from '~/components/ui/command';
import { Input } from '~/components/ui/input';
import { cn } from '~/lib/utils';

export function HeaderSearch() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const getImageUrl = useAction(api.recipeImages.getImageUrl);

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Query recipes with debounced search
  const searchResults = useQuery(
    api.recipes.searchRecipes,
    debouncedQuery.trim().length > 0
      ? { searchQuery: debouncedQuery.trim() }
      : 'skip',
  );

  // Fetch image URLs for search results
  const [imageUrls, setImageUrls] = useState<Map<Id<'recipes'>, string | null>>(
    new Map(),
  );
  const runIdRef = useRef(0);

  useEffect(() => {
    if (!searchResults) return;

    const currentRunId = ++runIdRef.current;

    const fetchImageUrls = async () => {
      const urlMap = new Map<Id<'recipes'>, string | null>();
      const promises = searchResults
        .filter((recipe) => recipe.primaryImageId)
        .map(async (recipe) => {
          try {
            const url = await getImageUrl({
              imageId: recipe.primaryImageId!,
            });
            // Only update if this run is still current
            if (currentRunId === runIdRef.current) {
              urlMap.set(recipe._id, url);
            }
          } catch (error) {
            // Only update if this run is still current
            if (currentRunId === runIdRef.current) {
              console.error('Failed to load image URL:', error);
              urlMap.set(recipe._id, null);
            }
          }
        });

      await Promise.all(promises);
      // Only update state if this run is still current
      if (currentRunId === runIdRef.current) {
        setImageUrls(urlMap);
      }
    };

    fetchImageUrls();

    // Cleanup: invalidate the token so only the latest invocation updates state
    return () => {
      runIdRef.current++;
    };
  }, [searchResults, getImageUrl]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Show dropdown when there's a query
  useEffect(() => {
    if (debouncedQuery.trim().length > 0) {
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  }, [debouncedQuery]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  };

  const handleInputFocus = () => {
    if (searchQuery.trim().length > 0) {
      setIsOpen(true);
    }
  };

  const handleItemSelect = (recipeId: Id<'recipes'>) => {
    navigate({
      to: '/recipes/$recipeId',
      params: { recipeId },
      search: { tab: 'about' },
    });
    setSearchQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsOpen(false);
      setSearchQuery('');
    }
  };

  return (
    <div ref={containerRef} className="relative w-full sm:w-64">
      <div className="relative">
        <SearchIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none z-10" />
        <Input
          type="search"
          placeholder="Search recipes..."
          value={searchQuery}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          onKeyDown={handleKeyDown}
          className={cn('pl-8 w-full')}
        />
      </div>

      {isOpen && debouncedQuery.trim().length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50">
          <Command
            className="rounded-lg border bg-popover shadow-md max-h-[300px]"
            shouldFilter={false}
          >
            <CommandList className="max-h-[300px]">
              {searchResults === undefined ? (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Searching...
                </div>
              ) : searchResults.length === 0 ? (
                <CommandEmpty>No recipes found.</CommandEmpty>
              ) : (
                searchResults.map((recipe) => {
                  const imageUrl = imageUrls.get(recipe._id);
                  return (
                    <CommandItem
                      key={recipe._id}
                      value={recipe._id}
                      onSelect={() => handleItemSelect(recipe._id)}
                      className="cursor-pointer"
                    >
                      <div className="flex items-center gap-3 w-full">
                        {/* Image on the left */}
                        <div className="flex-shrink-0 w-12 h-12 rounded overflow-hidden bg-muted">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={recipe.title}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="h-full w-full flex items-center justify-center">
                              <img
                                src="/soup.svg"
                                alt="Default recipe image"
                                className="h-6 w-6"
                              />
                            </div>
                          )}
                        </div>
                        {/* Title and description on the right */}
                        <div className="flex flex-col gap-1 flex-1 min-w-0">
                          <span className="text-sm font-medium truncate">
                            {recipe.title}
                          </span>
                          {recipe.description && (
                            <span className="text-xs text-muted-foreground line-clamp-1">
                              {recipe.description}
                            </span>
                          )}
                        </div>
                      </div>
                    </CommandItem>
                  );
                })
              )}
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}
