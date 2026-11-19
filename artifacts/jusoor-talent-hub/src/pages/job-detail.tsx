import { useState } from 'react';
import { Link, useLocation, useParams } from 'wouter';
import { ArrowLeft, Lock, Pencil, Send, Trash2 } from 'lucide-react';
import { useListJobs, getListJobsQueryKey, useListApplications, getListApplicationsQueryKey, useDeleteJob } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryTag, ConfirmDelete, EmptyState, ErrorState, Monogram } from '@/components/bits';
import { ApplyDialog, JobDialog } from '@/components/forms';
import { POLL, STAGE_TONE, ago, errMsg, useInvalidateAll } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account-context';
import { useAuth } from '@clerk/react';

export default function JobDetail() {
  const { account } = useAccount();
  const { isSignedIn } = useAuth();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [, nav] = useLocation();
  const jobs = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const apps = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), enabled: !!isSignedIn, refetchInterval: POLL } });
  const del = useDeleteJob();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [edit, setEdit] = useState(false);
  const [apply, setApply] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const j = jobs.data?.find((x) => x.id === id);
  const mine = (apps.data ?? []).filter((a) => a.jobId === id);

  if (jobs.isLoading) return <div className="mx-auto max-w-5xl px-5 py-16 space-y-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-14 w-2/3" /><Skeleton className="h-48 w-full" /></div>;
  if (jobs.error) return <div className="mx-auto max-w-5xl px-5 py-16"><ErrorState message={errMsg(jobs.error)} onRetry={() => jobs.refetch()} /></div>;
  if (!j) return <div className="mx-auto max-w-5xl px-5 py-16"><EmptyState title="Opening not found" body="It may have been removed." action={<Link href="/jobs" className="rounded-full border px-4 py-2 text-sm">Back to openings</Link>} /></div>;

  const isOpen = j.status === 'Open';
  const canManage = account?.role === 'admin' || ((account?.role === 'employer' || account?.role === 'recruiter') && j.isOwner);
  const canApply = account?.role === 'talent';

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <Link href="/jobs" data-testid="link-back" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Openings</Link>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <article className="rise">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryTag c={j.category} />
            <span className={cn('rounded-full px-2.5 py-0.5 text-[11px]', isOpen ? 'bg-[hsl(160_35%_82%)] text-[hsl(160_45%_20%)]' : 'bg-muted')} data-testid="status-job">{j.status}</span>
          </div>
          <h1 className="mt-4 text-4xl md:text-6xl font-light tracking-tight leading-[1.02]" data-testid="text-job-title">{j.title}</h1>
          <p className="mt-3 text-lg text-foreground/75">{j.company}</p>
          <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-2xl border bg-border">
            {[['Location', j.location], ['Type', j.type], ['Salary', j.salary || 'Not listed'], ['Posted', ago(j.createdAt)]].map(([k, v]) => (
              <div key={k} className="bg-card p-4"><dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{k}</dt><dd className="mt-1 text-sm">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-10 whitespace-pre-line text-[17px] leading-relaxed text-foreground/85">{j.description}</div>
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24 self-start">
          <div className="rounded-2xl bg-ink p-6 text-sand">
            <p className="font-display text-2xl font-light">{!isOpen ? 'This opening is closed' : canApply ? 'Ready for your next step?' : 'Find the right fit?'}</p>
            <p className="mt-2 text-sm text-sand/70">{!isOpen ? 'This role is no longer accepting applications.' : canApply ? 'Apply with your Jusoor talent profile. Your application status is visible in your workspace.' : isSignedIn ? 'Talent members can apply using their Jusoor profile.' : 'Create a talent account to apply for this opening.'}</p>
            {canApply ? <button data-testid="button-apply" disabled={!isOpen} onClick={() => setApply(true)}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-saffron px-5 py-3 font-medium text-ink transition hover:-translate-y-0.5 disabled:opacity-50 disabled:translate-y-0">
              {isOpen ? <><Send className="h-4 w-4" /> Apply now</> : <><Lock className="h-4 w-4" /> Closed</>}
            </button> : !isSignedIn ? <Link href="/sign-up" className="mt-5 inline-flex w-full justify-center rounded-full bg-saffron px-5 py-3 font-medium text-ink">Create a talent account</Link> : null}
          </div>
          {canManage && <div className="flex gap-2">
            <button data-testid="button-edit-job" onClick={() => setEdit(true)} className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted transition"><Pencil className="h-3.5 w-3.5" /> Edit</button>
            <button data-testid="button-delete-job" onClick={() => setConfirm(true)} className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
          </div>}
          {canManage && <div className="rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between"><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Applicants</p><span className="font-display text-xl">{j.applicationCount}</span></div>
            <div className="mt-4 space-y-3">
              {apps.isLoading ? <Skeleton className="h-10 w-full" /> : mine.length === 0 ? <p className="text-sm text-muted-foreground">No one yet.</p> : mine.map((a) => (
                <div key={a.id} className="flex items-center gap-3">
                  <Monogram name={a.talentName} size="sm" />
                  <Link href={`/talent/${a.talentId}`} className="min-w-0 flex-1 hover:text-clay"><p className="text-sm font-medium truncate">{a.talentName}</p><p className="text-xs text-muted-foreground truncate">{a.talentRole}</p></Link>
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px]', STAGE_TONE[a.stage])}>{a.stage}</span>
                </div>
              ))}
            </div>
            {j.applicationCount > 0 && <Link href="/workspace" className="mt-4 block text-sm text-clay underline">Manage in workspace</Link>}
          </div>}
          {isSignedIn && account?.role === 'talent' && <div className="rounded-2xl border bg-card p-5">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Your application</p>
            {mine[0] ? <div className="mt-3"><span className={cn('rounded-full px-2.5 py-0.5 text-xs', STAGE_TONE[mine[0].stage])}>{mine[0].stage}</span><Link href="/workspace" className="mt-3 block text-sm text-clay underline">Track in your workspace</Link></div> : <p className="mt-2 text-sm text-muted-foreground">You haven’t applied yet.</p>}
          </div>}
        </aside>
      </div>

      {canManage && <JobDialog open={edit} onOpenChange={setEdit} job={j} />}
      {canApply && <ApplyDialog open={apply} onOpenChange={setApply} job={j} existingTalentIds={mine.map((a) => a.talentId)} />}
      {canManage && <ConfirmDelete open={confirm} onOpenChange={setConfirm} title={`Delete "${j.title}"?`}
        description={<><p>This removes the opening from Jusoor.</p>{j.applicationCount > 0 && <p className="font-medium text-destructive">{j.applicationCount} related applications will also be deleted.</p>}<p>This cannot be undone.</p></>}
        onConfirm={async () => {
          try {
            await del.mutateAsync({ id: j.id });
            await invalidate();
            toast({ title: 'Opening deleted', description: `${j.title} was removed.` });
            nav('/jobs');
          } catch (e) { toast({ title: 'Could not delete', description: errMsg(e), variant: 'destructive' }); throw e; }
        }} />}
    </div>
  );
}
