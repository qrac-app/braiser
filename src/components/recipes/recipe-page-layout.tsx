export function RecipePageLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="h-[calc(100vh-3.5rem)] flex flex-col">
      <div className="w-full flex-1 flex flex-col min-h-0">{children}</div>
    </main>
  );
}
