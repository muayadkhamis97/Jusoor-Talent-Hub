import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { Link } from 'wouter';
import {
  getGetAdminApprovalsQueryKey,
  getGetAdminOverviewQueryKey,
  useGetAdminApprovals,
  useReviewAdminApproval,
} from '@workspace/api-client-react';
import { ErrorState } from '@/components/bits';
import { useToast } from '@/hooks/use-toast';
import { errMsg, useInvalidateAll } from '@/lib/jusoor';
import { useLanguage } from '@/lib/language';

function ReviewSection({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  const { t } = useLanguage();
  return (
    <section className="rounded-2xl border bg-card">
      <div className="flex items-center justify-between border-b px-5 py-4">
        <h3 className="font-display text-xl">{t(title)}</h3>
        <span className="rounded-full bg-clay/10 px-2.5 py-1 font-mono text-xs text-clay">{count}</span>
      </div>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

export function AdminApprovals() {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const invalidateAll = useInvalidateAll();
  const queue = useGetAdminApprovals({
    query: { queryKey: getGetAdminApprovalsQueryKey(), refetchInterval: 30_000 },
  });
  const review = useReviewAdminApproval();
  const total = (queue.data?.talents.length ?? 0) + (queue.data?.jobs.length ?? 0) + (queue.data?.applications.length ?? 0) + (queue.data?.deactivationRequests.length ?? 0);

  const decide = async (kind: 'talents' | 'jobs' | 'applications' | 'deactivations', id: number, approvalStatus: 'approved' | 'rejected') => {
    try {
      await review.mutateAsync({ kind, id, data: { approvalStatus } });
      await Promise.all([
        invalidateAll(),
        queryClient.invalidateQueries({ queryKey: getGetAdminApprovalsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }),
      ]);
      toast({
        title: t(kind === 'deactivations'
          ? approvalStatus === 'approved' ? 'Profile deactivation approved' : 'Deactivation request declined'
          : approvalStatus === 'approved' ? 'Approved for Jusoor' : 'Rejected for Jusoor'),
        description: t(kind === 'deactivations'
          ? approvalStatus === 'approved' ? 'The profile is now hidden from employers. Existing records are preserved.' : 'The profile remains active and visible.'
          : 'The item owner can see this review status in their workspace.'),
      });
    } catch (error) {
      toast({ title: t('Could not save review'), description: t(errMsg(error)), variant: 'destructive' });
    }
  };

  const reviewActions = (kind: 'talents' | 'jobs' | 'applications' | 'deactivations', id: number, canApprove = true) => (
    <div className="mt-3 flex gap-2">
      <button type="button" disabled={review.isPending || !canApprove} onClick={() => void decide(kind, id, 'approved')}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-xs font-medium text-sand disabled:cursor-not-allowed disabled:opacity-40">
        <ShieldCheck className="h-3.5 w-3.5" /> {t('Approve')}
      </button>
      <button type="button" disabled={review.isPending} onClick={() => void decide(kind, id, 'rejected')}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-destructive/30 px-3.5 text-xs text-destructive hover:bg-destructive/5 disabled:opacity-40">
        <X className="h-3.5 w-3.5" /> {t('Reject')}
      </button>
    </div>
  );

  return (
    <section aria-labelledby="admin-approvals-title" className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Review before publishing')}</p>
          <h2 id="admin-approvals-title" className="mt-1 font-display text-2xl">{t('Items waiting for review')}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{t('Jobs stay private, profiles cannot apply, and applications stay hidden from employers until approved. A profile remains visible to employers until its deactivation request is approved.')}</p>
        </div>
        {!queue.isLoading && !queue.isError && <span className="font-mono text-xs text-muted-foreground">{total} {t('waiting')}</span>}
      </div>

      {queue.isLoading && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="h-56 animate-pulse rounded-2xl border bg-card" />)}</div>}
      {queue.isError && <ErrorState message={errMsg(queue.error)} onRetry={() => void queue.refetch()} />}
      {queue.data && total === 0 && <p className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">{t('Nothing is waiting for review.')}</p>}
      {queue.data && total > 0 && (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          <ReviewSection title="Candidate profiles" count={queue.data.talents.length}>
            {queue.data.talents.length === 0 ? <p className="text-sm text-muted-foreground">{t('No candidate profiles are waiting.')}</p> :
              queue.data.talents.map((profile) => <article key={profile.id} className="rounded-xl border p-4">
                <p className="font-medium">{profile.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{profile.role} · {profile.location}</p>
                <p className="mt-2 text-xs text-muted-foreground">{t('Submitted')} {new Date(profile.createdAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}</p>
                <Link href={`/talent/${profile.id}`} className="mt-2 inline-flex items-center gap-1 text-xs text-clay hover:underline">{t('View profile')} <ExternalLink className="h-3 w-3" /></Link>
                {reviewActions('talents', profile.id)}
              </article>)}
          </ReviewSection>

          <ReviewSection title="Job postings" count={queue.data.jobs.length}>
            {queue.data.jobs.length === 0 ? <p className="text-sm text-muted-foreground">{t('No job postings are waiting.')}</p> :
              queue.data.jobs.map((job) => <article key={job.id} className="rounded-xl border p-4">
                <p className="font-medium">{job.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{job.company} · {job.location}</p>
                <p className="mt-2 text-xs text-muted-foreground">{t(job.status)} · {t('Submitted')} {new Date(job.createdAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}</p>
                <Link href={`/jobs/${job.id}`} className="mt-2 inline-flex items-center gap-1 text-xs text-clay hover:underline">{t('View opening')} <ExternalLink className="h-3 w-3" /></Link>
                {reviewActions('jobs', job.id)}
              </article>)}
          </ReviewSection>

          <ReviewSection title="Applications" count={queue.data.applications.length}>
            {queue.data.applications.length === 0 ? <p className="text-sm text-muted-foreground">{t('No applications are waiting.')}</p> :
              queue.data.applications.map((application) => <article key={application.id} className="rounded-xl border p-4">
                <p className="font-medium">{application.talentName} <span className="font-normal text-muted-foreground">· {application.talentRole}</span></p>
                <p className="mt-1 text-sm">{t('Applied for')} {application.jobTitle} <span className="text-muted-foreground">· {application.company}</span></p>
                {application.coverNote && <p className="mt-3 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">{application.coverNote}</p>}
                <p className="mt-2 text-xs text-muted-foreground">{t('Submitted')} {new Date(application.createdAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}</p>
                {!application.canApprove && application.blockedReason && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t(application.blockedReason)}</p>}
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  <Link href={`/talent/${application.talentId}`} className="inline-flex items-center gap-1 text-xs text-clay hover:underline">{t('View profile')} <ExternalLink className="h-3 w-3" /></Link>
                  <Link href={`/jobs/${application.jobId}`} className="inline-flex items-center gap-1 text-xs text-clay hover:underline">{t('View opening')} <ExternalLink className="h-3 w-3" /></Link>
                </div>
                {reviewActions('applications', application.id, application.canApprove)}
              </article>)}
          </ReviewSection>

          <ReviewSection title="Profile deactivation requests" count={queue.data.deactivationRequests.length}>
            {queue.data.deactivationRequests.length === 0 ? <p className="text-sm text-muted-foreground">{t('No profile deactivation requests are waiting.')}</p> :
              queue.data.deactivationRequests.map((request) => <article key={request.id} className="rounded-xl border p-4">
                <p className="font-medium">{request.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">{request.role} · {request.location}</p>
                <p className="mt-2 text-xs text-muted-foreground">{t('Requested')} {new Date(request.requestedAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}</p>
                <Link href={`/talent/${request.id}`} className="mt-2 inline-flex items-center gap-1 text-xs text-clay hover:underline">{t('View profile')} <ExternalLink className="h-3 w-3" /></Link>
                {reviewActions('deactivations', request.id)}
              </article>)}
          </ReviewSection>
        </div>
      )}
    </section>
  );
}
