import { api } from '@convex/_generated/api';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from 'convex/react';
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
                searchResults.map((recipe) => (
                  <CommandItem
                    key={recipe._id}
                    value={recipe._id}
                    onSelect={() => handleItemSelect(recipe._id)}
                    className="cursor-pointer"
                  >
                    <div className="flex flex-col gap-1 py-1">
                      <span className="text-sm font-medium">
                        {recipe.title}
                      </span>
                      {recipe.description && (
                        <span className="text-xs text-muted-foreground line-clamp-1">
                          {recipe.description}
                        </span>
                      )}
                    </div>
                  </CommandItem>
                ))
              )}
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}
