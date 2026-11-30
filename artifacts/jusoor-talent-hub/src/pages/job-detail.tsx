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
import { useAccount } from '@/lib/account';
import { ApplicationCard } from '@/components/applications';
import { useLanguage } from '@/lib/language';

export default function JobDetail() {
  const { t, language } = useLanguage();
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [, nav] = useLocation();
  const jobs = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const acc = useAccount();
  const apps = useListApplications({ query: { queryKey: getListApplicationsQueryKey(), refetchInterval: POLL, enabled: acc.enrolled } });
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
  if (!j) return <div className="mx-auto max-w-5xl px-5 py-16"><EmptyState title="Opening not found" body="It may have closed or been removed." action={<Link href="/jobs" className="rounded-full border px-4 py-2 text-sm">{t('Back to openings')}</Link>} /></div>;

  const isOpen = j.status === 'Open';

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <Link href="/jobs" data-testid="link-back" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {t('Openings')}</Link>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <article className="rise">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryTag c={j.category} />
            <span className={cn('rounded-full px-2.5 py-0.5 text-[11px]', isOpen ? 'bg-[hsl(160_35%_82%)] text-[hsl(160_45%_20%)]' : 'bg-muted')} data-testid="status-job">{t(j.status)}</span>
            {j.canManage && j.approvalStatus !== 'approved' && <span className={cn('rounded-full px-2.5 py-0.5 text-[11px]', j.approvalStatus === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-destructive/10 text-destructive')}>{t(j.approvalStatus === 'pending' ? 'Pending review' : 'Rejected')}</span>}
            {j.canManage && <span className="font-mono text-[10px] uppercase tracking-wider text-clay border border-clay/40 rounded-full px-2 py-0.5">{t('You manage this')}</span>}
          </div>
          <h1 className="mt-4 text-4xl md:text-6xl font-light tracking-tight leading-[1.02]" data-testid="text-job-title">{j.title}</h1>
          <div className="mt-3 flex items-center gap-3 text-lg text-foreground/75">
            {j.companyLogoUrl && <img src={`${import.meta.env.BASE_URL.replace(/\/$/, '')}${j.companyLogoUrl}`} alt="" className="h-12 w-12 rounded-xl border bg-white object-contain p-1" />}
            <span>{j.company}</span>
          </div>
          <dl className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-2xl border bg-border">
            {[['Location', j.location], ['Type', t(j.type)], ['Salary', j.salary || t('Not listed')], ['Posted', ago(j.createdAt, language)]].map(([k, v]) => (
              <div key={k} className="bg-card p-4"><dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t(k)}</dt><dd className="mt-1 text-sm">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-10 whitespace-pre-line text-[17px] leading-relaxed text-foreground/85">{j.description}</div>
        </article>

        <aside className="space-y-4 lg:sticky lg:top-24 self-start">
          <div className="rounded-2xl bg-ink p-6 text-sand">
            {!acc.signedIn ? (
              <>
                <p className="font-display text-2xl font-light">{t(isOpen ? 'Interested in this role?' : 'This opening is closed')}</p>
                <p className="mt-2 text-sm text-sand/70">{t('Sign in to apply with a private profile. Only')} {j.company} {t('and Jusoor recruiters will see it.')}</p>
                {isOpen && <Link href="/sign-in" data-testid="link-apply-sign-in" className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-saffron px-5 py-3 font-medium text-ink transition hover:-translate-y-0.5"><Send className="h-4 w-4" /> {t('Sign in to apply')}</Link>}
              </>
            ) : !acc.enrolled ? (
              <>
                <p className="font-display text-2xl font-light">{t('Finish setting up')}</p>
                <p className="mt-2 text-sm text-sand/70">{t("Tell us whether you're hiring or looking, then come back to apply.")}</p>
                <Link href="/workspace" data-testid="link-finish-setup" className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-saffron px-5 py-3 font-medium text-ink transition hover:-translate-y-0.5">{t('Choose your account type')}</Link>
              </>
            ) : acc.can.apply ? (
              <>
                <p className="font-display text-2xl font-light">{t(isOpen ? (acc.role === 'candidate' ? 'Think you fit?' : 'Know someone who fits?') : 'This opening is closed')}</p>
                <p className="mt-2 text-sm text-sand/70">{t(isOpen ? 'Your profile and cover note go only to this hiring team and Jusoor recruiters.' : 'It is no longer accepting applications.')}</p>
                <button data-testid="button-apply" disabled={!isOpen} onClick={() => setApply(true)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-saffron px-5 py-3 font-medium text-ink transition hover:-translate-y-0.5 disabled:opacity-50 disabled:translate-y-0">
                  {isOpen ? <><Send className="h-4 w-4" /> {t(acc.role === 'candidate' ? 'Apply' : 'Submit an application')}</> : <><Lock className="h-4 w-4" /> {t('Closed')}</>}
                </button>
              </>
            ) : (
              <>
                <p className="font-display text-2xl font-light">{t(j.canManage ? 'Your opening' : 'Employer view')}</p>
                <p className="mt-2 text-sm text-sand/70">{t(j.canManage ? (j.approvalStatus === 'pending' ? 'This opening stays private until an admin approves it.' : j.approvalStatus === 'rejected' ? 'This opening was not approved. Edit it to send it for review again.' : isOpen ? 'Listed publicly. Applicants appear below and in your workspace.' : 'Closed and hidden from the public list. Reopen it via Edit.') : 'Employer accounts can post and review roles but not apply.')}</p>
              </>
            )}
          </div>
          {j.canManage && (
            <div className="flex gap-2">
              <button data-testid="button-edit-job" onClick={() => setEdit(true)} className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted transition"><Pencil className="h-3.5 w-3.5" /> {t('Edit')}</button>
              <button data-testid="button-delete-job" onClick={() => setConfirm(true)} className="flex-1 inline-flex items-center justify-center gap-2 rounded-full border border-destructive/30 px-4 py-2 text-sm text-destructive hover:bg-destructive/10 transition"><Trash2 className="h-3.5 w-3.5" /> {t('Delete')}</button>
            </div>
          )}
          {acc.role === 'candidate' && mine.length > 0 && (
            <div className="rounded-2xl border bg-card p-5" data-testid="panel-my-application">
              <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Your application')}</p>
              {mine.map((a) => (
                <div key={a.id} className="mt-3 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{a.talentName}</span>
                   <span className={cn('rounded-full px-2 py-0.5 text-[11px]', STAGE_TONE[a.stage])}>{t(a.stage)}</span>
                </div>
              ))}
              <Link href="/workspace" className="mt-4 block text-sm text-clay underline">{t('View or withdraw in workspace')}</Link>
            </div>
          )}
          {j.canManage && (
            <div className="rounded-2xl border bg-card p-5">
              <div className="flex items-center justify-between"><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Applicants')}</p><span className="font-display text-xl" data-testid="text-applicant-count">{mine.length}</span></div>
              <div className="mt-4 space-y-3">
                {apps.isLoading ? <Skeleton className="h-10 w-full" /> : mine.length === 0 ? <p className="text-sm text-muted-foreground">{t('No one yet.')}</p> : mine.map((a) => (
                  <div key={a.id} className="flex items-center gap-3">
                    <Monogram name={a.talentName} size="sm" />
                    <Link href={`/talent/${a.talentId}`} className="min-w-0 flex-1 hover:text-clay"><p className="text-sm font-medium truncate">{a.talentName}</p><p className="text-xs text-muted-foreground truncate">{a.talentRole}</p></Link>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px]', STAGE_TONE[a.stage])}>{t(a.stage)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {j.canManage && acc.role && mine.length > 0 && (
        <section className="mt-14">
          <h2 className="text-3xl font-light">{t('Review applicants')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('Move people through stages and keep internal notes. Candidates never see your notes.')}</p>
          <div className="mt-6 grid gap-4">{mine.map((a, i) => <ApplicationCard key={a.id} app={a} role={acc.role!} index={i} />)}</div>
        </section>
      )}

      {j.canManage && <JobDialog open={edit} onOpenChange={setEdit} job={j} />}
      {acc.can.apply && <ApplyDialog open={apply} onOpenChange={setApply} job={j} existingTalentIds={mine.map((a) => a.talentId)} />}
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} title={`${t('Delete')} “${j.title}”?`}
        description={<><p>{t('This removes the opening from the public list and your workspace.')}</p>{mine.length > 0 && <p className="font-medium text-destructive">{mine.length} {t(mine.length === 1 ? 'related application' : 'related applications')} {t('will also be deleted.')}</p>}<p>{t('This cannot be undone.')}</p></>}
        onConfirm={async () => {
          try {
            await del.mutateAsync({ id: j.id });
            await invalidate();
            toast({ title: t('Opening deleted'), description: `${j.title} ${t('was removed.')}` });
            nav('/jobs');
          } catch (e) { toast({ title: t('Could not delete'), description: t(errMsg(e)), variant: 'destructive' }); throw e; }
        }} />
    </div>
  );
}
