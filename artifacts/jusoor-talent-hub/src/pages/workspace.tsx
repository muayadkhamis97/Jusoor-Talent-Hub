import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { Search, Trash2 } from 'lucide-react';
import {
  useGetSummary, getGetSummaryQueryKey, useListActivity, getListActivityQueryKey, useListApplications, getListApplicationsQueryKey,
  useUpdateApplication, useDeleteApplication, type Application, type ApplicationUpdate,
} from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ConfirmDelete, EmptyState, ErrorState, Monogram, PageHead } from '@/components/bits';
import { Field, fieldCls } from '@/components/forms';
import { POLL, STAGES, STAGE_TONE, ago, errMsg, useInvalidateAll } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account-context';

export default function Workspace() {
  const { account } = useAccount();
  const summary = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), refetchInterval: POLL } });
  const activity = useListActivity({ query: { queryKey: getListActivityQueryKey(), refetchInterval: POLL } });
  const apps = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), refetchInterval: POLL } });
  const [stage, setStage] = useState('All');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Application | null>(null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (apps.data ?? []).filter((a) => (stage === 'All' || a.stage === stage) && (!s || [a.talentName, a.jobTitle, a.company].join(' ').toLowerCase().includes(s)));
  }, [apps.data, stage, q]);

  const s = summary.data;
  const maxStage = Math.max(1, ...(s?.stages.map((x) => x.count) ?? [1]));
  const maxCat = Math.max(1, ...(s?.categories.map((x) => x.count) ?? [1]));

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16 space-y-10">
      <PageHead eyebrow={account?.role === 'talent' ? 'Talent workspace' : 'Recruitment workspace'} title={account?.role === 'talent' ? <>Your next <em className="text-clay">move.</em></> : <>Where every <em className="text-clay">match</em> stands.</>} />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border bg-border rise">
        {summary.isLoading ? [0, 1, 2, 3].map((i) => <div key={i} className="bg-card p-6"><Skeleton className="h-10 w-16" /></div>) :
          summary.error ? <div className="col-span-full bg-card p-4"><ErrorState message={errMsg(summary.error)} onRetry={() => summary.refetch()} /></div> :
          s && [['Talent profiles', s.talents], ['Open roles', s.openJobs], ['Applications', s.applications], ['Hired', s.hired]].map(([k, v], i) => (
            <div key={k} className={cn('p-6', i === 3 ? 'bg-ink text-sand' : 'bg-card')}>
              <p className={cn('font-mono text-[10px] uppercase tracking-[0.18em]', i === 3 ? 'text-saffron' : 'text-muted-foreground')}>{k}</p>
              <p className="mt-2 font-display text-5xl font-light" data-testid={`kpi-${i}`}>{v}</p>
            </div>
          ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-2xl border bg-card p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Pipeline</p>
          <div className="mt-5 space-y-3">
            {summary.isLoading ? <Skeleton className="h-40" /> : s?.stages.map((x) => (
              <button key={x.name} onClick={() => setStage(stage === x.name ? 'All' : x.name)} data-testid={`bar-stage-${x.name}`} className="group grid w-full grid-cols-[90px_1fr_32px] items-center gap-3 text-left">
                <span className={cn('text-sm', stage === x.name && 'text-clay font-medium')}>{x.name}</span>
                <span className="h-7 rounded-md bg-muted overflow-hidden">
                  <span className={cn('block h-full origin-left rounded-md transition-transform duration-700', x.name === 'Rejected' ? 'bg-destructive/40' : x.name === 'Hired' ? 'bg-ink' : 'bg-clay/80 group-hover:bg-clay')}
                    style={{ transform: `scaleX(${x.count / maxStage})` }} />
                </span>
                <span className="font-mono text-sm text-right">{x.count}</span>
              </button>
            ))}
          </div>
          {s && s.categories.length > 0 && (
            <>
              <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Talent by category</p>
              <div className="mt-4 flex items-end gap-3 h-28">
                {s.categories.map((c) => (
                  <div key={c.name} className="flex flex-1 flex-col items-center gap-2 h-full justify-end">
                    <span className="font-mono text-xs">{c.count}</span>
                    <span className="w-full rounded-t-md bg-saffron/80 origin-bottom transition-transform duration-700" style={{ height: '100%', transform: `scaleY(${Math.max(0.04, c.count / maxCat)})` }} />
                    <span className="text-[11px] text-muted-foreground truncate max-w-full">{c.name}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="rounded-2xl border bg-card p-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Recent activity</p>
          <ol className="mt-5 relative space-y-5 border-l pl-5 max-h-[420px] overflow-y-auto">
            {activity.isLoading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-10" />) :
              activity.error ? <ErrorState message={errMsg(activity.error)} onRetry={() => activity.refetch()} /> :
              !activity.data?.length ? <p className="text-sm text-muted-foreground">Nothing has happened yet.</p> :
              activity.data.map((a) => (
                <li key={a.id} className="relative" data-testid={`activity-${a.id}`}>
                  <span className="absolute -left-[25px] top-1.5 h-2 w-2 rounded-full bg-clay ring-4 ring-card" />
                  <p className="text-sm">{a.message}</p>
                  <p className="text-xs text-muted-foreground">{ago(a.createdAt)}</p>
                </li>
              ))}
          </ol>
        </div>
      </div>

      {/* Applications */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <h2 className="text-3xl font-light">Applications</h2>
          <div className="relative md:w-72">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input data-testid="input-search-applications" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by person or role" className="w-full rounded-full border bg-card py-2.5 pl-10 pr-4 text-sm outline-none focus:border-clay" />
          </div>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...STAGES].map((x) => (
            <button key={x} data-testid={`filter-stage-${x}`} onClick={() => setStage(x)} className={cn('shrink-0 rounded-full border px-3.5 py-1.5 text-sm transition', stage === x ? 'bg-ink text-sand border-ink' : 'bg-card')}>{x}</button>
          ))}
        </div>
        {apps.isLoading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-xl" />)}</div> :
          apps.error ? <ErrorState message={errMsg(apps.error)} onRetry={() => apps.refetch()} /> :
          list.length === 0 ? (
            <EmptyState title={apps.data?.length ? 'No applications at this stage' : 'No applications yet'}
              body={apps.data?.length ? 'Pick another stage or clear the search.' : 'Open a role and put a talent profile forward to start the pipeline.'}
              action={<Link href="/jobs" className="rounded-full bg-clay px-5 py-2 text-sm text-primary-foreground">Browse openings</Link>} />
          ) : (
            <div className="overflow-hidden rounded-2xl border bg-card divide-y">
              {list.map((a) => (
                <button key={a.id} data-testid={`row-application-${a.id}`} onClick={() => setSelected(a)} className="group grid w-full gap-3 px-4 py-4 text-left transition hover:bg-muted/50 md:grid-cols-[1.2fr_1.2fr_auto_auto] md:items-center">
                  <span className="flex items-center gap-3 min-w-0"><Monogram name={a.talentName} size="sm" /><span className="min-w-0"><span className="block font-medium truncate">{a.talentName}</span><span className="block text-xs text-muted-foreground truncate">{a.talentRole}</span></span></span>
                  <span className="min-w-0"><span className="block text-sm truncate">{a.jobTitle}</span><span className="block text-xs text-muted-foreground truncate">{a.company}</span></span>
                  <span className={cn('justify-self-start rounded-full px-2.5 py-0.5 text-xs', STAGE_TONE[a.stage])}>{a.stage}</span>
                  <span className="text-xs text-muted-foreground md:w-28 md:text-right">{ago(a.createdAt)}</span>
                </button>
              ))}
            </div>
          )}
      </section>

      <ApplicationSheet app={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function ApplicationSheet({ app, onClose }: { app: Application | null; onClose: () => void }) {
  return (
    <Sheet open={!!app} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        {app && <ApplicationEditor key={app.id} app={app} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

function ApplicationEditor({ app, onClose }: { app: Application; onClose: () => void }) {
  const [v, setV] = useState<ApplicationUpdate>({ stage: app.stage, notes: app.notes });
  const [confirm, setConfirm] = useState(false);
  const update = useUpdateApplication();
  const del = useDeleteApplication();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const dirty = v.stage !== app.stage || v.notes !== app.notes;

  const save = async () => {
    try {
      await update.mutateAsync({ id: app.id, data: v });
      await invalidate();
      toast({ title: 'Application updated', description: `${app.talentName} is now at ${v.stage}.` });
      onClose();
    } catch (e) { toast({ title: 'Could not update', description: errMsg(e), variant: 'destructive' }); }
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle className="font-display text-3xl font-light text-left">{app.talentName}</SheetTitle>
        <SheetDescription className="text-left">{app.talentRole} — applying for <strong>{app.jobTitle}</strong> at {app.company}</SheetDescription>
      </SheetHeader>
      <div className="mt-6 space-y-6">
        <div className="flex gap-3 text-sm">
          <Link href={`/talent/${app.talentId}`} className="text-clay underline">View profile</Link>
          <Link href={`/jobs/${app.jobId}`} className="text-clay underline">View opening</Link>
        </div>
        {app.canManage ? <Field label="Stage">
          <div className="grid grid-cols-3 gap-2">
            {STAGES.map((st) => (
              <button key={st} type="button" data-testid={`stage-${st}`} onClick={() => setV({ ...v, stage: st })}
                className={cn('rounded-xl border px-2 py-2 text-xs transition', v.stage === st ? cn(STAGE_TONE[st], 'border-transparent ring-2 ring-clay/40') : 'hover:bg-muted')}>{st}</button>
            ))}
          </div>
        </Field> : <div><p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Application stage</p><p className={cn('mt-2 inline-block rounded-full px-3 py-1 text-sm', STAGE_TONE[app.stage])}>{app.stage}</p></div>}
        {app.canManage && <Field label="Notes" hint={`${v.notes.length}/3000`}>
          <textarea data-testid="input-app-notes" rows={7} maxLength={3000} className={fieldCls} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} placeholder="Interview feedback, next steps…" />
        </Field>}
        <p className="text-xs text-muted-foreground">Submitted {ago(app.createdAt)}. Employer notes remain private to the opening owner.</p>
        <div className="flex gap-2">
          {app.canManage && <button data-testid="button-save-application" disabled={!dirty || update.isPending} onClick={save} className="flex-1 rounded-full bg-clay px-5 py-2.5 text-sm font-medium text-primary-foreground transition disabled:opacity-50">{update.isPending ? 'Saving…' : 'Save changes'}</button>}
          <button data-testid="button-delete-application" onClick={() => setConfirm(true)} className="rounded-full border border-destructive/30 px-4 text-destructive hover:bg-destructive/10" aria-label="Delete application"><Trash2 className="h-4 w-4" /></button>
        </div>
      </div>
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} title="Delete this application?"
        description={<p>{app.talentName}'s application for {app.jobTitle} will be removed. The profile and the opening stay. This cannot be undone.</p>}
        onConfirm={async () => {
          try {
            await del.mutateAsync({ id: app.id });
            await invalidate();
            toast({ title: 'Application deleted' });
            onClose();
          } catch (e) { toast({ title: 'Could not delete', description: errMsg(e), variant: 'destructive' }); throw e; }
        }} />
    </>
  );
}
