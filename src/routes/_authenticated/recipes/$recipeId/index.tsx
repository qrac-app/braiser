import { api } from '@convex/_generated/api';
import { createFileRoute } from '@tanstack/react-router';
import { Authenticated, useAction, useQuery } from 'convex/react';
import { ArrowLeftIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import type { ImperativePanelHandle } from 'react-resizable-panels';
import type { Id } from '@convex/_generated/dataModel';
import { CollaboratorsList } from '~/components/recipes/collaborators-list';
import { RecipeAbout } from '~/components/recipes/recipe-about';
import { RecipeChat } from '~/components/recipes/recipe-chat';
import { RecipeDiffView } from '~/components/recipes/recipe-diff-view';
import { RecipeHeader } from '~/components/recipes/recipe-header';
import { RecipeHistory } from '~/components/recipes/recipe-history';
import { RecipeImages } from '~/components/recipes/recipe-images';
import { RecipePageLayout } from '~/components/recipes/recipe-page-layout';
import { RecipeSettings } from '~/components/recipes/recipe-settings';
import { Button } from '~/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { RecipeDetailSkeleton } from '~/components/ui/recipe-detail-skeleton';
import { cn } from '~/lib/utils';

const validTabs = [
  'about',
  'ingredients',
  'instructions',
  'notes',
  'collaborators',
  'photos',
  'history',
  'settings',
] as const;

type TabValue = (typeof validTabs)[number];

export const Route = createFileRoute('/_authenticated/recipes/$recipeId/')({
  loader: async ({ context, params }) => {
    const recipeId = params.recipeId as Id<'recipes'>;
    // Prefetch all recipe data in parallel - ConvexQueryClient will handle caching
    await Promise.all([
      context.convexClient.query(api.recipes.getRecipe, { recipeId }),
      context.convexClient.query(api.recipes.getCurrentVersion, { recipeId }),
      context.convexClient.query(api.proposals.listProposals, {
        recipeId,
        status: 'pending',
      }),
      context.convexClient.query(api.recipes.isRecipeOwner, { recipeId }),
    ]);
  },
  pendingComponent: RecipeDetailSkeleton,
  errorComponent: ({ error, reset }) => {
    const errorMessage = error.message || '';
    const isNotFound =
      errorMessage.includes('not found') ||
      errorMessage.includes('does not exist');
    const isPermissionDenied =
      errorMessage.includes('permission') ||
      errorMessage.includes('unauthorized');

    return (
      <Authenticated>
        <RecipePageLayout>
          <div className="flex-1 flex items-center justify-center px-4 pt-6">
            <div className="text-center space-y-4 max-w-md">
              <h2 className="text-2xl font-bold mb-2">
                {isNotFound
                  ? 'Recipe not found'
                  : isPermissionDenied
                    ? 'Access denied'
                    : 'Error loading recipe'}
              </h2>
              <p className="text-muted-foreground">
                {isNotFound
                  ? "The recipe you're looking for doesn't exist."
                  : isPermissionDenied
                    ? "You don't have permission to view this recipe."
                    : errorMessage ||
                      'Something went wrong while loading the recipe.'}
              </p>
              <div className="flex gap-2 justify-center">
                <Button onClick={reset}>Try Again</Button>
                {isNotFound || isPermissionDenied ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      window.location.href = '/dashboard';
                    }}
                  >
                    <ArrowLeftIcon className="mr-2 h-4 w-4" />
                    Back to Dashboard
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </RecipePageLayout>
      </Authenticated>
    );
  },
  component: RecipeDetail,
  validateSearch: (search: Record<string, unknown>) => {
    const tab = search.tab as string | undefined;
    const isValidTab = tab && validTabs.includes(tab as TabValue);
    return {
      tab: (isValidTab ? tab : 'about') as TabValue,
    };
  },
});

function RecipeDetail() {
  const { recipeId } = Route.useParams();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const activeTab = tab;
  const [aiChatAllowed, setAiChatAllowed] = useState<boolean | null>(null);
  const [isChatVisible, setIsChatVisible] = useState(false);
  const [showChatButton, setShowChatButton] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const chatPanelRef = useRef<ImperativePanelHandle>(null);
  const checkAIChatAccess = useAction(api.autumnFeatures.checkAIChatAccess);
  const isMountedRef = useRef(true);
  const timeoutHandlesRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  // Update URL when tab changes
  const setActiveTab = (newTab: string) => {
    // Validate that the tab is a valid tab value
    const validTab = validTabs.includes(newTab as TabValue)
      ? (newTab as TabValue)
      : 'about';
    navigate({
      to: '/recipes/$recipeId',
      params: { recipeId },
      search: { tab: validTab },
      replace: true,
    });
  };

  const recipe = useQuery(api.recipes.getRecipe, {
    recipeId: recipeId as Id<'recipes'>,
  });
  const currentVersion = useQuery(api.recipes.getCurrentVersion, {
    recipeId: recipeId as Id<'recipes'>,
  });
  const pendingProposals =
    useQuery(api.proposals.listProposals, {
      recipeId: recipeId as Id<'recipes'>,
      status: 'pending',
    }) ?? [];
  const isOwner =
    useQuery(api.recipes.isRecipeOwner, {
      recipeId: recipeId as Id<'recipes'>,
    }) ?? false;

  // Check AI chat access with retry logic for auth race conditions
  useEffect(() => {
    isMountedRef.current = true;
    let retryCount = 0;
    const maxRetries = 5; // Increased retries to handle slower auth propagation
    const baseDelay = 300; // Start with 300ms

    const checkAccess = async (): Promise<void> => {
      try {
        const result = await checkAIChatAccess({});

        // Check if unmounted after async operation
        if (!isMountedRef.current) {
          return;
        }

        // Check if we got AUTH_PENDING error
        if (result.error === 'AUTH_PENDING' && retryCount < maxRetries) {
          retryCount++;
          // Exponential backoff: 300ms, 600ms, 1200ms, 2400ms, 4800ms
          const delay = baseDelay * Math.pow(2, retryCount - 1);
          const timeoutHandle = setTimeout(() => {
            if (isMountedRef.current) {
              checkAccess();
            }
          }, delay);
          timeoutHandlesRef.current.push(timeoutHandle);
          return;
        }

        // If retries exhausted with AUTH_PENDING, explicitly set to false
        if (result.error === 'AUTH_PENDING' && retryCount >= maxRetries) {
          setAiChatAllowed(false);
          return;
        }

        // Only set state if we got a valid result (not AUTH_PENDING)
        if (result.error !== 'AUTH_PENDING') {
          setAiChatAllowed(result.allowed);
          // Only show chat if feature is enabled
          if (result.allowed) {
            setIsChatVisible(true);
          }
        }
      } catch (error) {
        // Check if unmounted after async operation
        if (!isMountedRef.current) {
          return;
        }

        const errorMessage =
          error instanceof Error ? error.message : String(error);
        // Retry on auth errors
        if (
          (errorMessage.includes('No customer identifier') ||
            errorMessage.includes('Unauthenticated')) &&
          retryCount < maxRetries
        ) {
          retryCount++;
          const delay = baseDelay * Math.pow(2, retryCount - 1);
          const timeoutHandle = setTimeout(() => {
            if (isMountedRef.current) {
              checkAccess();
            }
          }, delay);
          timeoutHandlesRef.current.push(timeoutHandle);
          return;
        }
        console.error('Error checking AI chat access:', error);
        setAiChatAllowed(false);
      }
    };

    checkAccess();

    // Cleanup: cancel all pending timeouts and mark as unmounted
    return () => {
      isMountedRef.current = false;
      timeoutHandlesRef.current.forEach((handle) => clearTimeout(handle));
      timeoutHandlesRef.current = [];
    };
  }, [checkAIChatAccess]);

  // Determine which tabs have pending proposals based on actual operations
  const hasIngredientProposals = pendingProposals.some((p) =>
    p.operations.some((op) => op.target === 'ingredient'),
  );
  const hasStepProposals = pendingProposals.some((p) =>
    p.operations.some((op) => op.target === 'step'),
  );
  const hasNoteProposals = pendingProposals.some((p) =>
    p.operations.some((op) => op.target === 'note'),
  );
  const hasMetadataProposals = pendingProposals.some((p) =>
    p.operations.some((op) => op.target === 'metadata'),
  );

  // Handle chat visibility changes with animation
  useEffect(() => {
    // Only handle chat visibility if AI chat is allowed
    if (aiChatAllowed !== true) {
      setShowChatButton(false);
      return;
    }

    if (chatPanelRef.current) {
      if (isChatVisible) {
        chatPanelRef.current.expand();
        setShowChatButton(false); // Hide button immediately when chat becomes visible
      } else {
        chatPanelRef.current.collapse();
        // Delay showing button until animation completes (300ms matches transition duration)
        const timer = setTimeout(() => {
          setShowChatButton(true);
        }, 350);
        return () => clearTimeout(timer);
      }
    }
  }, [isChatVisible, aiChatAllowed]);

  // Recipe should be loaded by loader, but handle null case for safety
  if (recipe === null) {
    return (
      <Authenticated>
        <RecipePageLayout>
          <div className="flex-1 flex items-center justify-center px-4 pt-6">
            <div className="text-center space-y-4">
              <h2 className="text-2xl font-bold mb-2">Recipe not found</h2>
              <p className="text-muted-foreground mb-4">
                The recipe you're looking for doesn't exist or you don't have
                permission to view it.
              </p>
              <Button onClick={() => navigate({ to: '/dashboard' })}>
                <ArrowLeftIcon className="mr-2 h-4 w-4" />
                Back to Dashboard
              </Button>
            </div>
          </div>
        </RecipePageLayout>
      </Authenticated>
    );
  }

  // If recipe is still undefined (shouldn't happen with loader), show loading
  if (recipe === undefined) {
    return <RecipeDetailSkeleton />;
  }

  return (
    <Authenticated>
      <RecipePageLayout>
        <PanelGroup direction="horizontal" className="flex-1 min-h-0">
          {/* Left Column: Recipe Header + Tabs + Content */}
          <Panel
            id="recipe-content"
            order={1}
            defaultSize={aiChatAllowed === true && isChatVisible ? 65 : 100}
            minSize={30}
            className="flex flex-col min-h-0"
          >
            <div className="flex flex-col min-h-0 h-full px-4 pt-6 pb-1">
              {/* Recipe Header - Sticky */}
              <RecipeHeader
                recipe={recipe}
                recipeId={recipeId as Id<'recipes'>}
                showChatButton={aiChatAllowed === true ? showChatButton : false}
                onShowChat={() => setIsChatVisible(true)}
              />

              {/* Tabs */}
              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="flex-1 flex flex-col min-h-0"
              >
                <TabsList className="shrink-0 mb-4">
                  <TabsTrigger
                    value="about"
                    className={cn(
                      hasMetadataProposals &&
                        'relative border-primary/50 bg-primary/5',
                    )}
                  >
                    About
                    {hasMetadataProposals && (
                      <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger
                    value="ingredients"
                    className={cn(
                      hasIngredientProposals &&
                        'relative border-primary/50 bg-primary/5',
                    )}
                  >
                    Ingredients
                    {hasIngredientProposals && (
                      <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger
                    value="instructions"
                    className={cn(
                      hasStepProposals &&
                        'relative border-primary/50 bg-primary/5',
                    )}
                  >
                    Instructions
                    {hasStepProposals && (
                      <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger
                    value="notes"
                    className={cn(
                      hasNoteProposals &&
                        'relative border-primary/50 bg-primary/5',
                    )}
                  >
                    Notes
                    {hasNoteProposals && (
                      <span className="ml-1.5 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="collaborators">Collaborators</TabsTrigger>
                  <TabsTrigger value="photos">Photos</TabsTrigger>
                  <TabsTrigger value="history">History</TabsTrigger>
                  {isOwner && (
                    <TabsTrigger value="settings">Settings</TabsTrigger>
                  )}
                </TabsList>

                {/* Tab Content - Each tab scrolls independently */}
                <TabsContent
                  value="about"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeAbout
                    recipe={recipe}
                    currentVersion={currentVersion}
                  />
                </TabsContent>
                <TabsContent
                  value="ingredients"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeDiffView
                    recipeId={recipeId as Id<'recipes'>}
                    section="ingredients"
                    activeTab={activeTab}
                  />
                </TabsContent>
                <TabsContent
                  value="instructions"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeDiffView
                    recipeId={recipeId as Id<'recipes'>}
                    section="steps"
                    activeTab={activeTab}
                  />
                </TabsContent>
                <TabsContent
                  value="notes"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeDiffView
                    recipeId={recipeId as Id<'recipes'>}
                    section="notes"
                    activeTab={activeTab}
                  />
                </TabsContent>
                <TabsContent
                  value="collaborators"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <CollaboratorsList recipeId={recipeId as Id<'recipes'>} />
                </TabsContent>
                <TabsContent
                  value="photos"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeImages recipeId={recipeId as Id<'recipes'>} />
                </TabsContent>
                <TabsContent
                  value="history"
                  className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                >
                  <RecipeHistory recipeId={recipeId as Id<'recipes'>} />
                </TabsContent>
                {isOwner && (
                  <TabsContent
                    value="settings"
                    className="mt-0 flex-1 overflow-y-auto min-h-0 -mx-4 px-4"
                  >
                    <RecipeSettings recipeId={recipeId as Id<'recipes'>} />
                  </TabsContent>
                )}
              </Tabs>
            </div>
          </Panel>

          {aiChatAllowed === true && isChatVisible && (
            <PanelResizeHandle
              className="w-2 bg-border hover:bg-primary/20 transition-colors cursor-col-resize"
              onDragging={setIsResizing}
            />
          )}
          {/* Right Column: Chat Interface */}
          {aiChatAllowed === true && (
            <Panel
              id="recipe-chat"
              order={2}
              ref={chatPanelRef}
              defaultSize={35}
              minSize={20}
              collapsible
              collapsedSize={0}
              className={cn(
                'flex flex-col min-h-0 overflow-hidden',
                !isResizing && 'transition-all duration-300 ease-in-out',
              )}
            >
              <RecipeChat
                recipeId={recipeId as Id<'recipes'>}
                activeTab={activeTab}
                onTabChange={setActiveTab}
                isVisible={isChatVisible}
                onHide={() => setIsChatVisible(false)}
              />
            </Panel>
          )}
        </PanelGroup>
      </RecipePageLayout>
    </Authenticated>
  );
}
