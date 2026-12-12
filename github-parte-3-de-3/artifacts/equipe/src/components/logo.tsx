import { cn } from '@/lib/utils';

export function Logo({ inverted, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg width="30" height="30" viewBox="0 0 40 40" aria-hidden="true">
        <path d="M4 8a4 4 0 0 1 4-4h18l10 10v18a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill="hsl(48 96% 58%)" />
        <circle cx="27" cy="12" r="2.6" fill="hsl(192 58% 15%)" />
        <rect x="10" y="17" width="4" height="13" rx="1" fill="hsl(192 58% 15%)" />
        <rect x="17" y="21" width="4" height="9" rx="1" fill="hsl(192 58% 15%)" />
        <rect x="24" y="19" width="4" height="11" rx="1" fill="hsl(192 58% 15%)" />
      </svg>
      <span className={cn('font-display text-xl font-extrabold tracking-tight', inverted ? 'text-sidebar-foreground' : 'text-foreground')}>
        Equipe
      </span>
    </span>
  );
}
