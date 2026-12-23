import { cn } from '@/lib/utils';

/**
 * An exam's tile: its code on the exam's accent colour. A one- or two-letter
 * level suffix (the F in CCAR-F, the P in CCAR-P) sits on its own line, so
 * sibling exams never share a mark. The full code is always printed beside
 * the tile, so the tile is decoration for assistive tech.
 */
export function ExamMark({ code, accent, className }: { code: string; accent?: string | null; className?: string }) {
  const [head, tail] = code.split('-');
  const suffix = tail && tail.length <= 2 ? tail : null;
  return (
    <span
      aria-hidden
      className={cn('grid size-11 shrink-0 place-content-center rounded-xl text-center font-mono leading-none font-bold tracking-tight text-white shadow-sm', className)}
      style={{ background: `linear-gradient(135deg, color-mix(in oklch, ${accent ?? '#ea7a1f'} 78%, black), oklch(0.38 0.08 45))` }}
    >
      {/* Whole codes up to six letters (REACT, DOCKER), a size down so they fit the tile. */}
      <span className={head.length > 4 ? 'text-[0.58rem]' : 'text-[0.66rem]'}>{head.slice(0, 6)}</span>
      {suffix && <span className="mt-0.5 text-[0.58rem] opacity-80">{suffix}</span>}
    </span>
  );
}
