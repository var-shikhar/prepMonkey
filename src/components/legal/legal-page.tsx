// Building blocks for the privacy and terms pages: one layout, and a visible marker for facts
// only the owner can supply (legal entity, address, contact, governing law). Search the repo
// for <OwnerToFill to find every one still open.

export function LegalPage({ title, intro, updated, children }: { title: string; intro: string; updated: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-[2rem] leading-[1.08] font-semibold tracking-[-0.035em] sm:text-5xl">{title}</h1>
        <p className="text-muted-foreground">{intro}</p>
        <p className="text-xs text-muted-foreground">Last updated {updated}</p>
      </header>
      {children}
    </article>
  );
}

export function LegalSection({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-heading text-xl font-semibold tracking-[-0.02em] sm:text-2xl">{title}</h2>
      <div className="space-y-3 leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-medium [&_strong]:text-foreground [&_ul]:space-y-1.5">{children}</div>
    </section>
  );
}

/** A fact the owner still has to supply. Rendered visibly so it can't ship unnoticed. */
export function OwnerToFill({ children }: { children: React.ReactNode }) {
  return <mark className="rounded bg-banana/30 px-1 text-foreground">[to be confirmed: {children}]</mark>;
}
