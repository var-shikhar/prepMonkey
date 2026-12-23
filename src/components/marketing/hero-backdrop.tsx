/**
 * The texture behind the hero: a fine grid, like exam graph paper, visible only
 * in a soft pool around the headline. CSS only, static and purely decorative.
 */
export function HeroBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[62rem] overflow-hidden">
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: 'linear-gradient(to right, var(--hairline-strong) 1px, transparent 1px), linear-gradient(to bottom, var(--hairline-strong) 1px, transparent 1px)',
          backgroundSize: '72px 72px',
          backgroundPosition: 'center top',
          maskImage: 'radial-gradient(ellipse 55% 42% at 50% 30%, black 0%, transparent 80%)',
        }}
      />
    </div>
  );
}
