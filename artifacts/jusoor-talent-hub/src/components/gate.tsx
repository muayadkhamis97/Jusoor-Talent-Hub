import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight, Building2, Check, Lock, UserRound } from 'lucide-react';
import { useEnrollAccount, getGetAccountQueryKey, type AccountInputRole } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/bits';
import { useAccount } from '@/lib/account';
import { errMsg, useInvalidateAll } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/lib/language';

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-16 space-y-5" data-testid="skeleton-page">
      <Skeleton className="h-3 w-28" /><Skeleton className="h-12 w-2/3" />
      <div className="grid gap-4 md:grid-cols-3 pt-6"><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /><Skeleton className="h-36 rounded-2xl" /></div>
    </div>
  );
}

export function PrivateGate({ what = 'this page', signupRole }: { what?: string; signupRole?: AccountInputRole }) {
  const { t } = useLanguage();
  const signInHref = signupRole ? `/sign-in?role=${signupRole}` : '/sign-in';
  return (
    <div className="mx-auto max-w-xl px-5 py-24 text-center rise">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-ink text-saffron"><Lock className="h-5 w-5" /></div>
      <h1 className="mt-6 text-4xl font-light tracking-tight">{t('Sign in to see')} {t(what)}.</h1>
      <p className="mt-3 text-muted-foreground">{t("Talent profiles and applications are private. They're shown only to the person they belong to, employers they apply to, and Jusoor recruiters.")}</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href={signInHref} data-testid="link-gate-sign-in" className="rounded-full bg-ink px-6 py-3 text-sand transition hover:-translate-y-0.5">{t('Sign in')}</Link>
        <Link href={signupRole ? `/sign-up?role=${signupRole}` : '/sign-up'} data-testid="link-gate-sign-up" className="rounded-full border px-6 py-3 transition hover:bg-card">{t('Create an account')}</Link>
      </div>
    </div>
  );
}

const CHOICES: { role: AccountInputRole; icon: typeof UserRound; title: string; body: string; points: string[] }[] = [
  { role: 'candidate', icon: UserRound, title: "I'm looking for work", body: 'Build a private profile and apply to openings.', points: ['Your profile is visible only to you, employers you apply to, and our recruiters', 'Track every application stage', 'Withdraw any application at any time'] },
  { role: 'employer', icon: Building2, title: "I'm hiring", body: 'Post openings and review the people who apply.', points: ['Open roles are listed publicly; closed ones stay with you', 'See only the candidates who applied to your roles', 'Keep internal notes the candidate never sees'] },
];

export function Enrollment({ defaultRole }: { defaultRole?: AccountInputRole }) {
  const { t } = useLanguage();
  const qc = useQueryClient();
  const enroll = useEnrollAccount();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const [pick, setPick] = useState<AccountInputRole | null>(null);
  const [error, setError] = useState('');
  const autoEnrollmentStarted = useRef(false);

  const enrollRole = useCallback(async (role: AccountInputRole) => {
    setError('');
    try {
      const acc = await enroll.mutateAsync({ data: { role } });
      qc.setQueryData(getGetAccountQueryKey(), acc);
      await invalidate();
      toast({ title: t('You are all set'), description: t(role === 'candidate' ? 'Start with your private profile.' : 'Post your first opening whenever you are ready.') });
    } catch (e) {
      const msg = errMsg(e);
      if (/409|already/i.test(msg) || /409/.test(String((e as { status?: number })?.status))) {
        await qc.invalidateQueries({ queryKey: getGetAccountQueryKey() });
        return;
      }
      setError(msg);
    }
  }, [enroll.mutateAsync, invalidate, qc, t, toast]);

  useEffect(() => {
    if (!defaultRole || autoEnrollmentStarted.current) return;
    autoEnrollmentStarted.current = true;
    void enrollRole(defaultRole);
  }, [defaultRole, enrollRole]);

  const confirm = () => {
    if (pick) void enrollRole(pick);
  };

  if (defaultRole) {
    return (
      <div className="mx-auto max-w-xl px-5 py-16">
        {error ? (
          <ErrorState message={errMsg(error)} onRetry={() => { setError(''); void enrollRole(defaultRole); }} />
        ) : (
          <div className="space-y-5" role="status" aria-live="polite" data-testid="status-role-enrollment">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-12 w-2/3" />
            <p className="text-muted-foreground">{t('Setting up your workspace…')}</p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-14 md:py-20">
      <p className="rise font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('One last step')}</p>
      <h1 className="rise mt-3 text-4xl md:text-6xl font-light tracking-tight leading-[1.02]" style={{ animationDelay: '60ms' }}>{t('Which side of the')} <em className="text-clay">{t('bridge')}</em> {t('are you on?')}</h1>
      <p className="rise mt-4 max-w-xl text-foreground/70" style={{ animationDelay: '120ms' }}>{t("This decides what you can see and do. It's a one-time choice, so pick the one that fits how you'll use Jusoor.")}</p>
      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {CHOICES.map((c, i) => {
          const on = pick === c.role;
          return (
            <button key={c.role} type="button" data-testid={`option-role-${c.role}`} onClick={() => { setPick(c.role); setError(''); }} disabled={enroll.isPending}
              className={cn('rise group relative rounded-[1.75rem] border bg-card p-7 text-left transition duration-300 hover:-translate-y-1 hover:shadow-lg', on ? 'border-clay ring-4 ring-clay/15' : 'hover:border-clay/40')}
              style={{ animationDelay: `${180 + i * 80}ms` }}>
              <span className={cn('absolute right-6 top-6 grid h-7 w-7 place-items-center rounded-full border transition', on ? 'bg-clay border-clay text-primary-foreground' : 'text-transparent')}>
                <Check className={cn('h-4 w-4', on && 'pop')} />
              </span>
              <c.icon className="h-6 w-6 text-clay" />
              <p className="mt-5 font-display text-3xl font-light">{t(c.title)}</p>
              <p className="mt-2 text-foreground/70">{t(c.body)}</p>
              <ul className="mt-5 space-y-2 border-t pt-5">
                {c.points.map((p) => <li key={p} className="flex gap-2 text-sm text-foreground/75"><span className="mt-2 h-1 w-3 shrink-0 rounded bg-clay/60" />{t(p)}</li>)}
              </ul>
            </button>
          );
        })}
      </div>
      {error && <p data-testid="text-enroll-error" className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{t(error)} <button className="underline ml-1" onClick={confirm}>{t('Try again')}</button></p>}
      <div className="mt-8 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground max-w-sm">{t("Jusoor recruiters are added by our team directly and can't be chosen here.")}</p>
        <button data-testid="button-confirm-role" disabled={!pick || enroll.isPending} onClick={confirm}
          className="group inline-flex items-center justify-center gap-2 rounded-full bg-ink px-7 py-3.5 text-sand transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-40 disabled:translate-y-0 disabled:shadow-none">
          {enroll.isPending ? t('Setting up your workspace…') : pick ? `${t('Continue as')} ${t(pick)}` : t('Choose one to continue')}
          {!enroll.isPending && <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />}
        </button>
      </div>
    </div>
  );
}

/** Requires a signed-in, enrolled account before rendering private content. */
export function Members({ children, what, defaultRole }: { children: ReactNode; what?: string; defaultRole?: AccountInputRole }) {
  const acc = useAccount();
  if (acc.loading) return <PageSkeleton />;
  if (!acc.signedIn) return <PrivateGate what={what} signupRole={defaultRole} />;
  if (acc.error) return <div className="mx-auto max-w-xl px-5 py-16"><ErrorState message={errMsg(acc.error)} onRetry={() => acc.refetch()} /></div>;
  if (!acc.enrolled) return <Enrollment defaultRole={defaultRole} />;
  return <>{children}</>;
}
