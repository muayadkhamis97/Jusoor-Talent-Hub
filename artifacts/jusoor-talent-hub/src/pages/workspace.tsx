import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import { useUser } from '@clerk/react';
import { ArrowUpRight, Briefcase, MapPin, Pencil, Plus, Search, UserRound } from 'lucide-react';
import {
  useListTalents, getListTalentsQueryKey, useListJobs, getListJobsQueryKey, useListApplications, getListApplicationsQueryKey,
  useGetSummary, getGetSummaryQueryKey, useListActivity, getListActivityQueryKey, useRequestTalentDeactivation, type Talent, type Job,
} from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryTag, DemoNotice, EmptyState, ErrorState, Monogram } from '@/components/bits';
import { ApplicationCard } from '@/components/applications';
import { JobDialog, TalentDialog } from '@/components/forms';
import { EmployerBranding } from '@/components/employer-branding';
import { useAccount, ROLE_LABEL, type Role } from '@/lib/account';
import { AVAIL_DOT, POLL, STAGES, ago, errMsg } from '@/lib/jusoor';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/lib/language';
import { useToast } from '@/hooks/use-toast';

function Section({ eyebrow, title, action, children }: { eyebrow: string; title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const { t } = useLanguage();
  return (
    <section className="rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t(eyebrow)}</p><h2 className="mt-1 text-3xl font-light">{t(title)}</h2></div>
        {action}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const btn = 'inline-flex items-center gap-2 rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md';

function ProfilesPanel({ role }: { role: Role }) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const q = useListTalents({ query: { queryKey: getListTalentsQueryKey(), refetchInterval: POLL } });
  const requestDeactivation = useRequestTalentDeactivation();
  const [dialog, setDialog] = useState<{ open: boolean; t?: Talent }>({ open: false });
  const [confirmDeactivationId, setConfirmDeactivationId] = useState<number | null>(null);
  const list = role === 'recruiter' ? (q.data ?? []).slice(0, 6) : q.data ?? [];
  const submitDeactivationRequest = async (id: number) => {
    try {
      await requestDeactivation.mutateAsync({ id });
      setConfirmDeactivationId(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: getListTalentsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getListApplicationsQueryKey() }),
      ]);
      toast({ title: t('Deactivation request sent'), description: t('Your profile stays visible to employers until an admin approves the request.') });
    } catch (error) {
      toast({ title: t('Could not request deactivation'), description: t(errMsg(error)), variant: 'destructive' });
    }
  };
  return (
    <Section eyebrow={role === 'candidate' ? 'Private' : 'Talent'} title={role === 'candidate' ? 'Your profiles' : 'Recent profiles'}
      action={<div className="flex gap-2">{role === 'recruiter' && <Link href="/talent" className="rounded-full border px-4 py-2 text-sm hover:bg-card">{t('All talent')}</Link>}<button data-testid="button-new-profile" onClick={() => setDialog({ open: true })} className={btn}><Plus className="h-4 w-4" /> {t('New profile')}</button></div>}>
      {q.isLoading ? <div className="grid gap-3 sm:grid-cols-2"><Skeleton className="h-28 rounded-2xl" /><Skeleton className="h-28 rounded-2xl" /></div>
        : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
        : list.length === 0 ? <EmptyState title="No profile yet" body="Your profile is what employers see when you apply. Nobody else can browse it." action={<button onClick={() => setDialog({ open: true })} className={btn}>{t('Create your profile')}</button>} />
        : (
          <div className="grid gap-3 sm:grid-cols-2">
            {list.map((talent) => (
              <div key={talent.id} data-testid={`card-my-talent-${talent.id}`} className="group flex items-start gap-4 rounded-2xl border bg-card p-5 transition hover:shadow-md hover:border-clay/40">
                 <div className="relative h-12 w-12 shrink-0">
                   <Monogram name={talent.name} />
                   {talent.hasPhoto && <img src={`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/talents/${talent.id}/photo`} alt="" className="absolute inset-0 h-12 w-12 rounded-full object-cover" />}
                 </div>
                <Link href={`/talent/${talent.id}`} className="min-w-0 flex-1">
                  <p className="font-display text-xl truncate group-hover:text-clay transition">{talent.name}</p>
                  <p className="text-sm text-foreground/70 truncate">{talent.role}</p>
                   <p className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span className="flex items-center gap-1"><MapPin className="h-3 w-3" />{talent.location}</span><span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', AVAIL_DOT[talent.availability])} />{t(talent.availability)}</span></p>
                   <span className={cn('mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px]', talent.approvalStatus === 'approved' ? 'bg-emerald-100 text-emerald-800' : talent.approvalStatus === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-destructive/10 text-destructive')}>
                     {t(talent.approvalStatus === 'approved' ? 'Approved' : talent.approvalStatus === 'pending' ? 'Pending review' : 'Rejected')}
                   </span>
                    {talent.deactivationStatus === 'pending' && <span className="ml-1 mt-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] text-amber-900">{t('Deactivation pending')}</span>}
                    {talent.deactivationStatus === 'deactivated' && <span className="ml-1 mt-2 inline-flex rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">{t('Deactivated')}</span>}
                    {talent.deactivationStatus === 'rejected' && <span className="ml-1 mt-2 inline-flex rounded-full bg-destructive/10 px-2.5 py-1 text-[11px] text-destructive">{t('Deactivation declined')}</span>}
                </Link>
                 <div className="flex shrink-0 flex-col items-end gap-2">
                   {talent.canManage && talent.deactivationStatus !== 'deactivated' && <button data-testid={`button-edit-my-talent-${talent.id}`} aria-label={t('Edit profile')} onClick={() => setDialog({ open: true, t: talent })} className="rounded-full border p-2 transition hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>}
                   {role === 'candidate' && (talent.deactivationStatus === 'active' || talent.deactivationStatus === 'rejected') && (
                     confirmDeactivationId === talent.id
                       ? <div className="flex flex-col gap-1.5">
                           <button type="button" disabled={requestDeactivation.isPending} onClick={() => void submitDeactivationRequest(talent.id)} className="rounded-full bg-destructive px-3 py-1.5 text-[11px] font-medium text-white disabled:opacity-50">{requestDeactivation.isPending ? t('Sending…') : t('Confirm request')}</button>
                           <button type="button" onClick={() => setConfirmDeactivationId(null)} className="rounded-full border px-3 py-1.5 text-[11px]">{t('Cancel')}</button>
                         </div>
                       : <button type="button" onClick={() => setConfirmDeactivationId(talent.id)} className="rounded-full border border-destructive/30 px-3 py-1.5 text-[11px] text-destructive hover:bg-destructive/5">{t(talent.deactivationStatus === 'rejected' ? 'Request again' : 'Request deactivation')}</button>
                   )}
                 </div>
              </div>
            ))}
          </div>
        )}
      <TalentDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} talent={dialog.t} />
    </Section>
  );
}

function JobsPanel({ role }: { role: Role }) {
  const { t, language } = useLanguage();
  const q = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const [dialog, setDialog] = useState<{ open: boolean; j?: Job }>({ open: false });
  const mine = (q.data ?? []).filter((j) => j.canManage);
  const list = role === 'recruiter' ? mine.slice(0, 6) : mine;
  return (
    <Section eyebrow="Openings" title={role === 'employer' ? 'Your openings' : 'Openings'}
      action={<button data-testid="button-new-job" onClick={() => setDialog({ open: true })} className={btn}><Plus className="h-4 w-4" /> {t('Post opening')}</button>}>
      {q.isLoading ? <Skeleton className="h-24 rounded-2xl" /> : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
        : list.length === 0 ? <EmptyState title="No openings yet" body="Post a role and it appears on the public openings list. Only you see who applies." action={<button onClick={() => setDialog({ open: true })} className={btn}>{t('Post your first opening')}</button>} />
        : (
          <div className="divide-y rounded-2xl border bg-card">
            {list.map((j) => (
              <div key={j.id} data-testid={`row-my-job-${j.id}`} className="group flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
                <Link href={`/jobs/${j.id}`} className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><CategoryTag c={j.category} />
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px]', j.status === 'Open' && j.approvalStatus === 'approved' ? 'bg-[hsl(160_35%_82%)] text-[hsl(160_45%_20%)]' : 'bg-muted')}>{t(j.status === 'Open' && j.approvalStatus === 'approved' ? 'Public' : j.status === 'Closed' ? 'Closed · private' : 'Pending review')}</span>
                    {j.approvalStatus === 'rejected' && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive">{t('Rejected')}</span>}
                  </div>
                  <p className="mt-1.5 font-display text-xl truncate group-hover:text-clay transition">{j.title}</p>
                  <p className="text-xs text-muted-foreground">{j.company} · {j.location} · {ago(j.createdAt, language)}</p>
                </Link>
                <div className="flex items-center gap-4">
                  <div className="text-right"><p className="font-display text-2xl">{j.applicationCount}</p><p className="text-[11px] text-muted-foreground">{t('applicants')}</p></div>
                  <button data-testid={`button-edit-my-job-${j.id}`} aria-label={t('Edit opening')} onClick={() => setDialog({ open: true, j })} className="rounded-full border p-2 transition hover:bg-muted"><Pencil className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      <JobDialog open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} job={dialog.j} />
    </Section>
  );
}

function ApplicationsPanel({ role, stage, setStage }: { role: Role; stage: string; setStage: (stage: string) => void }) {
  const { t } = useLanguage();
  const q = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), refetchInterval: POLL } });
  const [search, setSearch] = useState('');
  const list = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (q.data ?? []).filter((a) => (stage === 'All' || a.stage === stage) &&
      (!term || [a.talentName, a.jobTitle, a.company].join(' ').toLowerCase().includes(term)));
  }, [q.data, stage, search]);
  const counts = useMemo(() => Object.fromEntries(STAGES.map((s) => [s, (q.data ?? []).filter((a) => a.stage === s).length])), [q.data]);
  return (
    <Section eyebrow={role === 'candidate' ? 'Your journey' : 'Pipeline'} title={role === 'candidate' ? 'Your applications' : 'Applications'}
      action={role === 'candidate' ? <Link href="/jobs" className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm hover:bg-card">{t('Browse openings')} <ArrowUpRight className="h-3.5 w-3.5" /></Link> : undefined}>
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input data-testid="input-search-applications" aria-label={t('Filter applications by person, role or company')} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('Filter by person or role')} className="w-full rounded-full border bg-card py-2.5 pl-10 pr-4 text-sm outline-none focus:border-clay" />
      </div>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {['All', ...STAGES].map((s) => (
          <button key={s} data-testid={`filter-app-stage-${s.toLowerCase()}`} onClick={() => setStage(s)}
            className={cn('rounded-full border px-3 py-1 text-xs transition', stage === s ? 'bg-ink text-sand border-ink' : 'bg-card hover:border-foreground/30')}>
            {t(s)}{s !== 'All' && <span className="ml-1.5 opacity-60">{counts[s] ?? 0}</span>}
          </button>
        ))}
      </div>
      {q.isLoading ? <div className="space-y-3"><Skeleton className="h-40 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>
        : q.error ? <ErrorState message={errMsg(q.error)} onRetry={() => q.refetch()} />
        : list.length === 0 ? <EmptyState title={q.data?.length ? `${t('Nothing at')} ${t(stage)}` : 'No applications yet'}
            body={t(q.data?.length ? 'Try another stage.' : role === 'candidate' ? 'Find an open role and apply with your profile.' : 'Applications to your openings will land here.')} />
        : <div className="grid gap-4">{list.map((a, i) => <ApplicationCard key={a.id} app={a} role={role} index={i} />)}</div>}
    </Section>
  );
}

function AgencyStats({ stage, setStage }: { stage: string; setStage: (stage: string) => void }) {
  const { t, language } = useLanguage();
  const s = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), refetchInterval: POLL } });
  const act = useListActivity({ query: { queryKey: getListActivityQueryKey(), refetchInterval: POLL } });
  const maxStage = Math.max(1, ...(s.data?.stages.map((x) => x.count) ?? [1]));
  const maxCat = Math.max(1, ...(s.data?.categories.map((x) => x.count) ?? [1]));
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr] rise">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px overflow-hidden rounded-2xl border bg-border">
        {s.isLoading ? [0, 1, 2, 3].map((i) => <div key={i} className="bg-card p-5"><Skeleton className="h-8 w-12" /></div>)
          : s.error ? <div className="col-span-full bg-card p-5"><ErrorState message={errMsg(s.error)} onRetry={() => s.refetch()} /></div>
          : s.data && ([['Profiles', s.data.talents], ['Open roles', s.data.openJobs], ['Applications', s.data.applications], ['Hired', s.data.hired]] as const).map(([k, v]) => (
            <div key={k} className="bg-card p-5"><p className="font-display text-4xl font-light" data-testid={`stat-${k.toLowerCase().replace(' ', '-')}`}>{v}</p><p className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t(k)}</p></div>
          ))}
      </div>
      <div className="rounded-2xl border bg-card p-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Recent activity')}</p>
        <ul className="mt-3 space-y-2.5 max-h-44 overflow-y-auto pr-1">
          {act.isLoading ? <Skeleton className="h-4 w-full" /> : act.error ? <li className="text-sm text-destructive">{errMsg(act.error)}</li>
            : (act.data ?? []).length === 0 ? <li className="text-sm text-muted-foreground">{t('Quiet so far.')}</li>
            : (act.data ?? []).slice(0, 12).map((a) => <li key={a.id} className="flex justify-between gap-3 text-sm"><span className="text-foreground/80">{a.message}</span><span className="shrink-0 font-mono text-[10px] text-muted-foreground">{ago(a.createdAt, language)}</span></li>)}
        </ul>
      </div>
      {s.data && (
        <div className="rounded-2xl border bg-card p-6 lg:col-span-2 grid gap-8 md:grid-cols-2">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Pipeline')}</p>
            <div className="mt-5 space-y-3">
              {s.data.stages.map((x) => (
                <button key={x.name} onClick={() => setStage(stage === x.name ? 'All' : x.name)} data-testid={`bar-stage-${x.name}`} className="group grid w-full grid-cols-[90px_1fr_32px] items-center gap-3 text-left" aria-label={`${t(x.name)}: ${x.count} ${t('applications')}`}>
                  <span className={cn('text-sm', stage === x.name && 'text-clay font-medium')}>{t(x.name)}</span>
                  <span className="h-7 rounded-md bg-muted overflow-hidden">
                    <span className={cn('block h-full origin-left rounded-md transition-transform duration-700', x.name === 'Rejected' ? 'bg-destructive/40' : x.name === 'Hired' ? 'bg-ink' : 'bg-clay/80 group-hover:bg-clay')}
                      style={{ transform: `scaleX(${x.count / maxStage})` }} />
                  </span>
                  <span className="font-mono text-sm text-right">{x.count}</span>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Talent by category')}</p>
            <div className="mt-4 flex items-end gap-3 h-36">
              {s.data.categories.map((c) => (
                <div key={c.name} className="flex flex-1 flex-col items-center gap-2 h-full justify-end" aria-label={`${t(c.name)}: ${c.count} ${t('profiles')}`}>
                  <span className="font-mono text-xs">{c.count}</span>
                  <span className="w-full rounded-t-md bg-saffron/80 origin-bottom transition-transform duration-700" style={{ height: '100%', transform: `scaleY(${Math.max(0.04, c.count / maxCat)})` }} />
                  <span className="text-[11px] text-muted-foreground truncate max-w-full">{t(c.name)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Workspace() {
  const { t } = useLanguage();
  const { role } = useAccount();
  const { user } = useUser();
  const [stage, setStage] = useState('All');
  if (!role) return null;
  const first = user?.firstName;
  return (
    <div className="mx-auto max-w-6xl px-5 py-12 md:py-16 space-y-14">
      <header className="rise flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay flex items-center gap-2">{role === 'employer' ? <Briefcase className="h-3.5 w-3.5" /> : <UserRound className="h-3.5 w-3.5" />} {t(ROLE_LABEL[role])} {t('workspace')}</p>
          <h1 className="mt-2 text-4xl md:text-6xl font-light tracking-tight leading-[1.02]" data-testid="text-workspace-greeting">
            {first ? <>{t('Welcome back,')} <em className="text-clay">{first}.</em></> : <>{t('Your')} <em className="text-clay">{t('workspace.')}</em></>}
          </h1>
          <p className="mt-3 max-w-xl text-foreground/70">
            {role === 'candidate' && t('Your profiles and applications. Only you, the employers you apply to, and Jusoor recruiters can see them.')}
            {role === 'employer' && t('Your openings and the people who applied to them. Internal notes stay with your team.')}
            {role === 'recruiter' && t('Manage your talent profiles, openings, and the applicants to your openings.')}
            {role === 'admin' && t('Manage platform records, invitations, and member access.')}
          </p>
        </div>
      </header>

      {(role === 'recruiter' || role === 'admin') && <AgencyStats stage={stage} setStage={setStage} />}
      {role === 'employer' && <EmployerBranding />}
      {(role === 'candidate' || role === 'recruiter' || role === 'admin') && <ProfilesPanel role={role} />}
      {(role === 'employer' || role === 'recruiter' || role === 'admin') && <JobsPanel role={role} />}
      <ApplicationsPanel role={role} stage={stage} setStage={setStage} />
      <DemoNotice />
    </div>
  );
}
