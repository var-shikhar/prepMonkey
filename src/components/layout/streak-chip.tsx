import { Flame, Snowflake } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** The header streak: the flame flickers once today's practice is in; a snowflake shows a freeze is covering a gap. */
export function StreakChip({ days, activeToday, todayItems, goal, pending = 0, freezes = 0 }: {
  days: number; activeToday: boolean; todayItems: number; goal: number; pending?: number; freezes?: number;
}) {
  const protectedByFreeze = !activeToday && pending > 0;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-sm font-semibold tabular-nums transition-colors',
            activeToday ? 'border-primary/30 bg-primary/10 text-primary-ink'
              : protectedByFreeze ? 'border-sky-400/40 bg-sky-400/10 text-sky-600 dark:text-sky-300'
              : 'border-hairline-strong bg-wash text-muted-foreground',
          )}
        >
          {protectedByFreeze
            ? <Snowflake className="size-4" />
            : <Flame className={cn('size-4', activeToday && 'fill-banana/70 motion-safe:animate-flicker')} />}
          {days}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {days ? `${days}-day streak` : 'No streak yet'} · {Math.min(todayItems, goal)}/{goal} questions today
        {protectedByFreeze ? ' · a streak freeze is covering the day you missed' : !activeToday && days > 0 ? ' · answer one question to keep it going' : ''}
        {freezes > 0 ? ` · ${freezes} freeze${freezes === 1 ? '' : 's'} held` : ''}
      </TooltipContent>
    </Tooltip>
  );
}
