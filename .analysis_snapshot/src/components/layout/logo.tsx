import { cn } from '~/lib/utils';

interface LogoProps {
  className?: string;
}

export function Logo({ className }: LogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 380 150"
      role="img"
      aria-label="braiser logo"
      className={cn('w-auto', className)}
      preserveAspectRatio="xMidYMid meet"
    >
      <title>braiser</title>
      <g
        fontFamily="Outfit, Manrope, Inter, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
        fontWeight="600"
        fontSize="110"
      >
        <text x="20" y="110" fill="#2E2B27" className="dark:fill-foreground">
          br
        </text>
        <text x="117" y="110" fill="#E67E22" className="dark:fill-[#F5A742]">
          ai
        </text>
        <text x="200" y="110" fill="#2E2B27" className="dark:fill-foreground">
          ser
        </text>
      </g>
    </svg>
  );
}
