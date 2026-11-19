import { useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { ArrowLeft, Briefcase, MapPin, Pencil, Trash2 } from 'lucide-react';
import { useListTalents, getListTalentsQueryKey, useListApplications, getListApplicationsQueryKey, useDeleteTalent } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryTag, ConfirmDelete, EmptyState, ErrorState, Monogram } from '@/components/bits';
import { TalentDialog } from '@/components/forms';
import { AVAIL_DOT, POLL, STAGE_TONE, ago, errMsg, useInvalidateAll } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account';

export default function TalentDetail() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [, nav] = useLocation();
  const talents = useListTalents({ query: { queryKey: getListTalentsQueryKey(), refetchInterval: POLL } });
  const apps = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), refetchInterval: POLL } });
  const { role } = useAccount();
  const del = useDeleteTalent();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const t = talents.data?.find((x) => x.id === id);
  const mine = (apps.data ?? []).filter((a) => a.talentId === id);

  if (talents.isLoading) return <div className="mx-auto max-w-5xl px-5 py-16 space-y-4"><Skeleton className="h-24 w-24 rounded-full" /><Skeleton className="h-10 w-1/2" /><Skeleton className="h-32 w-full" /></div>;
  if (talents.error) return <div className="mx-auto max-w-5xl px-5 py-16"><ErrorState message={errMsg(talents.error)} onRetry={() => talents.refetch()} /></div>;
  if (!t) return <div className="mx-auto max-w-5xl px-5 py-16"><EmptyState title="Profile not found" body="It may have been removed, or it isn't shared with your account." action={<Link href="/talent" className="rounded-full border px-4 py-2 text-sm">Back to directory</Link>} /></div>;

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:py-14">
      <Link href="/talent" data-testid="link-back" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Directory</Link>
      <div className="mt-8 rounded-[2rem] border bg-card p-6 md:p-10 rise">
        <div className="flex flex-col gap-6 md:flex-row md:items-start">
          <Monogram name={t.name} size="lg" />
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2"><CategoryTag c={t.category} /><span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground border rounded-full px-2 py-0.5">Private profile</span></div>
            <h1 className="mt-3 text-4xl md:text-5xl font-light tracking-tight" data-testid="text-talent-name">{t.name}</h1>
            <p className="mt-1 text-lg text-foreground/75">{t.role}</p>
            <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{t.location}</span>
              <span className="flex items-center gap-1"><Briefcase className="h-4 w-4" />{t.experience} years</span>
              <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', AVAIL_DOT[t.availability])} />{t.availability}</span>
            </div>
          </div>
          {t.canManage && <div className="flex gap-2">
            <button data-testid="button-edit-talent" onClick={() => setEdit(true)} className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted transition"><Pencil className="h-3.5 w-3.5" /> Edit</button>
            <button data-testid="button-delete-talent" onClick={() => setConfirm(true)} className="inline-flex items-center gap-2 rounded-full border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
          </div>}
        </div>
        <div className="mt-10 grid gap-10 md:grid-cols-[1.4fr_1fr]">
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">About</h2>
            <p className="mt-3 whitespace-pre-line leading-relaxed text-foreground/85">{t.bio || 'No bio written yet.'}</p>
          </div>
          <div>
            <h2 className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">Skills</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {t.skills.length ? t.skills.map((s) => <span key={s} className="rounded-full border bg-background px-3 py-1 text-sm">{s}</span>) : <p className="text-sm text-muted-foreground">None listed.</p>}
            </div>
          </div>
        </div>
      </div>

      <section className="mt-10">
        <h2 className="text-2xl font-light">Applications <span className="font-mono text-sm text-muted-foreground">({mine.length})</span></h2>
        <div className="mt-4 space-y-2">
          {apps.isLoading ? <Skeleton className="h-16 w-full" /> : mine.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{role === 'employer' ? 'No applications to your openings.' : <>Not put forward for any opening yet. <Link href="/jobs" className="text-clay underline">Browse openings</Link>.</>}</p>
          ) : mine.map((a) => (
            <Link key={a.id} href={`/jobs/${a.jobId}`} className="flex items-center justify-between gap-4 rounded-xl border bg-card px-4 py-3 hover:border-clay/40 transition">
              <div className="min-w-0"><p className="font-medium truncate">{a.jobTitle}</p><p className="text-xs text-muted-foreground">{a.company} · {ago(a.createdAt)}</p></div>
              <span className={cn('rounded-full px-2.5 py-0.5 text-xs', STAGE_TONE[a.stage])}>{a.stage}</span>
            </Link>
          ))}
        </div>
      </section>

      {t.canManage && <TalentDialog open={edit} onOpenChange={setEdit} talent={t} />}
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} title={`Delete ${t.name}?`}
        description={<><p>This permanently removes the profile.</p>{mine.length > 0 && <p className="font-medium text-destructive">{mine.length} related application{mine.length > 1 ? 's' : ''} will also be deleted.</p>}<p>This cannot be undone.</p></>}
        onConfirm={async () => {
          try {
            await del.mutateAsync({ id: t.id });
            await invalidate();
            toast({ title: 'Profile deleted', description: `${t.name} was removed.` });
            nav('/talent');
          } catch (e) { toast({ title: 'Could not delete', description: errMsg(e), variant: 'destructive' }); throw e; }
        }} />
    </div>
  );
}
