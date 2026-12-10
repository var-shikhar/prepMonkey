import { CoursesTable } from '@/components/admin/courses-table';
import { listCoursesForAdmin } from '@/server/admin/courses';
import { requireRole } from '@/server/session';

export const metadata = { title: 'Courses' };

export default async function AdminCoursesPage() {
  await requireRole('admin');
  const courses = await listCoursesForAdmin();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em]">Courses</h1>
        <p className="text-sm text-muted-foreground">
          Hide a course to take it off the catalog without deleting anything. Before you confirm, you&apos;ll see who it affects.
          Changes reach every server within five minutes.
        </p>
      </div>
      <CoursesTable initial={courses} />
    </div>
  );
}
