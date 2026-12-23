'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { isActive, MARKETING_NAV } from '@/lib/nav';
import { cn } from '@/lib/utils';

/** Visitors' links in the header: inline on wide screens, the current page marked. */
export function MarketingNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden flex-1 items-center justify-center gap-1 lg:flex">
      {MARKETING_NAV.map((item) => {
        const active = isActive(item, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
              active ? 'bg-wash text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Below the wide breakpoint the same links, plus Sign in, open from a menu button. */
export function MarketingMenu() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Open menu">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[min(20rem,85vw)] gap-0 p-0">
        <div className="border-b border-hairline px-5 py-4">
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription className="sr-only">Pages on PrepMonkey</SheetDescription>
        </div>
        <nav aria-label="Main" className="flex flex-col p-2">
          {MARKETING_NAV.map((item) => {
            const active = isActive(item, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center rounded-xl px-3 text-base font-medium transition-colors',
                  active ? 'bg-wash text-foreground' : 'text-muted-foreground hover:bg-wash hover:text-foreground',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto grid gap-2 border-t border-hairline p-4 pb-safe">
          <Button asChild variant="outline" size="xl"><Link href="/sign-in" onClick={() => setOpen(false)}>Sign in</Link></Button>
          <Button asChild variant="premium" size="xl"><Link href="/sign-up" onClick={() => setOpen(false)}>Start free</Link></Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
