'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LEARNER_SORTS, SEGMENTS } from '@/lib/learner-segments';
import { cn } from '@/lib/utils';

const ALL = 'all';

/** Search, segment, course and sort for the learner list, all kept in the URL. */
export function LearnerFilters({ exams }: { exams: { id: string; code: string; title: string }[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState(params.get('q') ?? '');

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params);
    if (value && value !== ALL) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    next.delete('exam'); // the admin nav's exam scope; this page filters by ?course=
    startTransition(() => router.replace(`${pathname}?${next.toString()}`, { scroll: false }));
  }

  // Debounce typing; skip when the URL already matches (first render, back/forward).
  useEffect(() => {
    if (search === (params.get('q') ?? '')) return;
    const t = setTimeout(() => update('q', search.trim() || null), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  return (
    <div className={cn('flex flex-col gap-2 transition-opacity sm:flex-row sm:flex-wrap sm:items-center', isPending && 'opacity-70')} aria-busy={isPending}>
      <div className="relative sm:w-64">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="h-9 pl-9" aria-label="Search learners" />
      </div>
      <Select value={params.get('segment') ?? ALL} onValueChange={(v) => update('segment', v)}>
        <SelectTrigger className="h-9 sm:w-44" aria-label="Segment"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All segments</SelectItem>
          {Object.entries(SEGMENTS).map(([k, s]) => <SelectItem key={k} value={k}>{s.label}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={params.get('course') ?? ALL} onValueChange={(v) => update('course', v)}>
        <SelectTrigger className="h-9 sm:w-52" aria-label="Course"><SelectValue /></SelectTrigger>
        <SelectContent className="max-w-[calc(100vw-2rem)]">
          <SelectItem value={ALL}>All courses</SelectItem>
          {exams.map((e) => <SelectItem key={e.id} value={e.id}><span className="font-semibold">{e.code}</span> <span className="text-muted-foreground">{e.title}</span></SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={params.get('sort') ?? 'recent'} onValueChange={(v) => update('sort', v === 'recent' ? null : v)}>
        <SelectTrigger className="h-9 sm:ml-auto sm:w-44" aria-label="Sort"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(LEARNER_SORTS).map(([k, label]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}
