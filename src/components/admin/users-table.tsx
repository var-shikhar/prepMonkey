'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';

interface Row { id: string; name: string; email: string; role: 'learner' | 'author' | 'admin'; createdAt: string; interviewAccess: boolean }

export function UsersTable({ selfId }: { selfId: string }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const key = ['admin', 'users', q] as const;
  const { data, isPending } = useQuery({ queryKey: key, queryFn: () => api.get<Row[]>(`/api/admin/users?q=${encodeURIComponent(q)}`), placeholderData: keepPreviousData });

  const setAccess = useMutation({
    mutationFn: ({ id, interviewAccess }: { id: string; interviewAccess: boolean }) => api.patch(`/api/admin/users/${id}`, { interviewAccess }),
    onMutate: async ({ id, interviewAccess }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Row[]>(key);
      queryClient.setQueryData<Row[]>(key, (rows) => rows?.map((r) => (r.id === id ? { ...r, interviewAccess } : r)));
      return { previous };
    },
    onError: (err, _v, ctx) => { if (ctx?.previous) queryClient.setQueryData(key, ctx.previous); toast.error(err instanceof Error ? err.message : 'Could not change interview access.'); },
    onSuccess: (_d, { interviewAccess }) => toast.success(interviewAccess ? 'AI interviews switched on' : 'AI interviews switched off'),
  });

  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: Row['role'] }) => api.patch(`/api/admin/users/${id}`, { role }),
    onMutate: async ({ id, role }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Row[]>(key);
      queryClient.setQueryData<Row[]>(key, (rows) => rows?.map((r) => (r.id === id ? { ...r, role } : r)));
      return { previous };
    },
    onError: (err, _v, ctx) => { if (ctx?.previous) queryClient.setQueryData(key, ctx.previous); toast.error(err instanceof Error ? err.message : 'Could not change the role.'); },
    onSuccess: (_d, { role }) => toast.success(`Role changed to ${role}`),
  });

  return (
    <div className="space-y-4">
      <div className="relative sm:max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="h-9 pl-9" aria-label="Search users" />
      </div>
      {/* Below md each row is a card: name and email on the left, the role picker on the right. */}
      <div className="overflow-x-auto glass rounded-3xl">
        <table className="w-full text-left text-sm max-md:block md:min-w-[42rem]">
          <thead className="border-b bg-wash text-xs text-muted-foreground max-md:hidden">
            <tr><th className="px-4 py-2.5 font-medium">Name</th><th className="px-4 py-2.5 font-medium">Email</th><th className="px-4 py-2.5 font-medium">Joined</th><th className="px-4 py-2.5 font-medium">Role</th><th className="px-4 py-2.5 font-medium">AI interviews</th></tr>
          </thead>
          <tbody className="divide-y max-md:block">
            {isPending && !data
              ? Array.from({ length: 5 }, (_, i) => <tr key={i} className="max-md:block"><td colSpan={5} className="px-4 py-3 max-md:block"><Skeleton className="h-5" /></td></tr>)
              : data?.map((u) => (
                <tr key={u.id} className="max-md:grid max-md:grid-cols-[minmax(0,1fr)_auto] max-md:items-center max-md:gap-y-1.5 max-md:gap-x-3 max-md:px-4 max-md:py-3">
                  <td className="px-4 py-2.5 font-medium max-md:truncate max-md:p-0">{u.name}{u.id === selfId && <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>}</td>
                  <td className="px-4 py-2.5 text-muted-foreground max-md:col-start-1 max-md:truncate max-md:p-0 max-md:text-xs">{u.email}</td>
                  <td className="px-4 py-2.5 text-muted-foreground max-md:hidden">{new Date(u.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}</td>
                  <td className="px-4 py-2.5 max-md:col-start-2 max-md:row-span-2 max-md:row-start-1 max-md:p-0">
                    <Select value={u.role} disabled={u.id === selfId} onValueChange={(role) => setRole.mutate({ id: u.id, role: role as Row['role'] })}>
                      <SelectTrigger className="h-8 w-32" aria-label={`Role for ${u.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="learner">Learner</SelectItem>
                        <SelectItem value="author">Author</SelectItem>
                        <SelectItem value="admin">Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-4 py-2.5 max-md:col-span-2 max-md:row-start-3 max-md:p-0">
                    {u.role === 'admin' ? (
                      <span className="text-xs text-muted-foreground">Always on</span>
                    ) : (
                      <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                        <Switch
                          checked={u.interviewAccess}
                          onCheckedChange={(on) => setAccess.mutate({ id: u.id, interviewAccess: on })}
                          aria-label={`AI interviews for ${u.name}`}
                        />
                        <span className="md:sr-only">AI interviews</span>
                      </label>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">Authors can write, import and moderate questions. Admins can also manage roles. AI mock interviews are off for new accounts: switch them on per person here.</p>
    </div>
  );
}
