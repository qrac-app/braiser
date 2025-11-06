import { Link } from '@tanstack/react-router';
import { HeaderSearch } from '~/components/layout/header-search';
import { UserMenu } from '~/components/layout/user-menu';

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-14 items-center px-4 max-w-7xl mx-auto">
        {/* Branding */}
        <Link
          to="/dashboard"
          className="flex items-center gap-2 font-semibold hover:opacity-80 transition-opacity shrink-0"
        >
          <span className="text-lg sm:text-xl">braiser</span>
        </Link>

        {/* Spacer */}
        <div className="flex-1 hidden sm:block" />

        {/* Right side: Search and Avatar */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <HeaderSearch />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
