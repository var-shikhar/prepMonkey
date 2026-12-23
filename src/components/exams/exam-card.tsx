import Link from 'next/link';
import { ExamMark } from '@/components/exams/exam-mark';
import { Progress } from '@/components/ui/progress';
import type { ExamCard as ExamCardData } from '@/server/exams';

const CATEGORY_LABEL = { certification: 'Certification', quiz: 'Quiz', interview: 'Interview prep' } as const;

export function ExamCard({ exam, readiness }: { exam: ExamCardData; readiness?: number | null }) {
  return (
    <Link href={`/exams/${exam.id}`} className="group block h-full rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <div className="glass flex h-full flex-col gap-4 rounded-2xl p-5 transition-colors group-hover:border-primary/50">
          <div className="flex items-center gap-3">
            <ExamMark code={exam.code} accent={exam.meta.accent} />
            <p className="text-sm text-muted-foreground">{exam.category === 'certification' && `${exam.code} · `}{CATEGORY_LABEL[exam.category]}</p>
          </div>

          <div className="space-y-1.5">
            <h3 className="font-heading text-lg font-semibold leading-snug text-balance">{exam.title.replace(' – ', ' – ')}</h3>
            {exam.meta.tagline && <p className="line-clamp-2 text-sm text-muted-foreground">{exam.meta.tagline}</p>}
          </div>

          <div className="mt-auto space-y-3">
            <p className="text-sm text-muted-foreground tabular-nums">
              {exam.itemCount} questions, {exam.timeLimitMinutes} min, pass {exam.passing.toLocaleString('en-US')}/{exam.scaleMax.toLocaleString('en-US')}
            </p>
            {readiness != null ? (
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs"><span className="text-muted-foreground">Readiness</span><span className="font-semibold">{readiness}%</span></div>
                <Progress value={readiness} className="h-1.5" />
              </div>
            ) : exam.questionCount > 0 && (
              <div className="text-sm text-muted-foreground tabular-nums">{exam.questionCount.toLocaleString('en-US')} practice questions</div>
            )}
          </div>
      </div>
    </Link>
  );
}
