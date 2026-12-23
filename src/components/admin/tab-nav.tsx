import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface TabDef<K extends string> { key: K; label: string; icon?: LucideIcon; count?: number }

/**
 * Page-level tabs kept in the URL (?tab=), so each tab renders on the server with only
 * its own data and can be linked to. Scrolls sideways on narrow screens.
 */
export function TabNav<K extends string>({ tabs, current, hrefFor, label }: { tabs: TabDef<K>[]; current: K; hrefFor: (k: K) => string; label: string }) {
  return (
    <nav aria-label={label} className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="inline-flex min-w-max gap-1 rounded-2xl border bg-wash/60 p-1">
        {tabs.map((t) => {
          const on = t.key === current;
          return (
            <Link
              key={t.key}
              href={hrefFor(t.key)}
              scroll={false}
              aria-current={on ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium whitespace-nowrap transition-colors',
                on ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t.icon && <t.icon className={cn('size-4', on && 'text-primary-ink')} />}
              {t.label}
              {t.count !== undefined && <span className="rounded-full bg-wash px-1.5 text-xs text-muted-foreground tabular-nums">{t.count.toLocaleString()}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
