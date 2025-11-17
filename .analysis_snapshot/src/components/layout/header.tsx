import { Link } from '@tanstack/react-router';
import { HeaderSearch } from '~/components/layout/header-search';
import { Logo } from '~/components/layout/logo';
import { ThemeToggle } from '~/components/layout/theme-toggle';
import { UserMenu } from '~/components/layout/user-menu';

export function Header() {
  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex h-14 items-center px-4 mx-auto">
        {/* Branding */}
        <Link
          to="/dashboard"
          className="flex items-center gap-2 font-semibold hover:opacity-80 transition-opacity shrink-0"
        >
          <Logo className="h-10 sm:h-12" />
        </Link>

        {/* Spacer */}
        <div className="flex-1 hidden sm:block" />

        {/* Right side: Search, Theme Toggle, and Avatar */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <HeaderSearch />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
