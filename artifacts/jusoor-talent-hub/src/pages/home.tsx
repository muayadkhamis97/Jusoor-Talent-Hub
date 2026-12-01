import { Link } from 'wouter';
import { ArrowUpRight, Compass, EyeOff, Handshake, Lock, Route as RouteIcon, Users } from 'lucide-react';
import { useListJobs, getListJobsQueryKey } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryTag, DemoNotice } from '@/components/bits';
import { useAccount } from '@/lib/account';
import { CATEGORIES, POLL } from '@/lib/jusoor';
import { useLanguage } from '@/lib/language';

const STEPS = [
  { icon: Compass, t: 'We listen first', b: 'Every engagement starts with a conversation about the work itself — the team, the pace, what success looks like at month six.' },
  { icon: Users, t: 'We introduce people, not stacks', b: 'A short, considered list of professionals whose experience and ambitions actually line up with the role.' },
  { icon: RouteIcon, t: 'We walk the whole bridge', b: 'From first application to offer, every stage is tracked openly so nobody is left wondering where things stand.' },
  { icon: Handshake, t: 'We stay honest', b: "If it isn't the right fit, we say so early. Good matches are built on clear expectations on both sides." },
];

export default function Home() {
  const { t } = useLanguage();
  const { signedIn } = useAccount();
  const jobs = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const open = (jobs.data ?? []).filter((j) => j.status === 'Open').slice(0, 4);
  const startHref = signedIn ? '/workspace' : '/sign-up?role=candidate';

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 pt-14 pb-20 md:grid-cols-12 md:pt-20">
          <div className="md:col-span-7 relative z-10">
            <p className="rise font-mono text-[11px] uppercase tracking-[0.25em] text-clay">{t('Jusoor Talent Hub — جسور')}</p>
            <h1 className="rise mt-5 text-[clamp(2.8rem,6.4vw,5.4rem)] font-light leading-[0.95] tracking-tight" style={{ animationDelay: '80ms' }}>
              {t('Bridging the')} <br /><em className="font-normal text-clay">{t('Opportunity Gap')}</em>
            </h1>
            <p className="rise mt-7 max-w-xl text-lg text-foreground/75 leading-relaxed" style={{ animationDelay: '160ms' }}>
              {t('We connect ambitious professionals with employers who will help them grow — and keep the whole journey visible, from first introduction to signed offer.')}
            </p>
            <div className="rise mt-9 flex flex-wrap gap-3" style={{ animationDelay: '240ms' }}>
              <Link href={startHref} data-testid="link-hero-start" className="group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sand transition hover:-translate-y-0.5 hover:shadow-lg">
                {signedIn ? t('Open your workspace') : t('Start privately')} <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <Link href="/jobs" data-testid="link-hero-jobs" className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-card/60 px-6 py-3 transition hover:bg-card hover:-translate-y-0.5">
                {t('Browse openings')}
              </Link>
            </div>
          </div>
          <div className="md:col-span-5 relative rise" style={{ animationDelay: '200ms' }}>
            <div className="drift relative aspect-[4/5] overflow-hidden rounded-[2.5rem] rounded-tl-[9rem] border shadow-xl">
              <img src={`${import.meta.env.BASE_URL}hero-bridge.jpg`} alt={t('A group of smiling young people taking a selfie together.')} className="h-full w-full object-cover" />
            </div>
            <div className="absolute -bottom-6 -left-4 md:-left-10 rounded-2xl border bg-card/95 p-4 shadow-lg backdrop-blur w-60">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{t('Visibility')}</p>
              <p className="mt-2 flex items-start gap-2 text-sm leading-snug"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-clay" />{t('Your profile is seen only by employers you apply to and our recruiters.')}</p>
            </div>
          </div>
        </div>
        {/* category marquee */}
        <div className="border-y bg-ink text-sand overflow-hidden py-4">
          <div className="marquee flex w-max gap-12 whitespace-nowrap font-display text-2xl italic font-light" style={{ animationDuration: `${CATEGORIES.length * 8}s` }}>
            {[...Array(4)].flatMap((_, k) => CATEGORIES.map((c) => <span key={`${k}-${c}`} className="flex items-center gap-12">{t(c)}<span className="text-saffron not-italic">/</span></span>))}
          </div>
        </div>
      </section>

      {/* Two sides */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="grid gap-6 md:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[2rem] bg-clay p-8 md:p-12 text-primary-foreground">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] opacity-80">{t('For professionals')}</p>
            <h2 className="mt-4 text-4xl md:text-5xl font-light leading-tight">{t('Your next chapter,')} <em>{t('described properly.')}</em></h2>
            <p className="mt-5 max-w-md opacity-90">{t("A profile that speaks to what you're great at and where you want to go — category, skills, experience, and whether you're available now or just open to the right offer.")}</p>
            <Link href={startHref} className="mt-8 inline-flex items-center gap-2 border-b border-current pb-0.5 hover:gap-3 transition-all">{signedIn ? t('Go to your workspace') : t('Create your private profile')} <ArrowUpRight className="h-4 w-4" /></Link>
          </div>
          <div className="rounded-[2rem] border bg-card p-8 md:p-12">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('For employers')}</p>
            <h2 className="mt-4 text-4xl font-light leading-tight">{t('Post a role. See who fits.')}</h2>
            <p className="mt-5 text-muted-foreground">{t('Share an opening publicly, see only the people who apply to it, and move each candidate through a clear six-stage pipeline.')}</p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {['Applied', 'Shortlisted', 'Interview', 'Offer', 'Hired'].map((s, i) => (
                  <span key={s} className="flex items-center gap-1.5 text-sm">
                   <span className="rounded-full bg-muted px-3 py-1">{t(s)}</span>{i < 4 && <span className="text-clay">—</span>}
                </span>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
              {!signedIn && <Link href="/agency" data-testid="link-employer-sign-up" className="inline-flex items-center gap-2 border-b border-current pb-0.5 hover:gap-3 transition-all">{t('Create an employer account')} <ArrowUpRight className="h-4 w-4" /></Link>}
              <Link href="/jobs" className="inline-flex items-center gap-2 border-b border-current pb-0.5 hover:gap-3 transition-all">{t('See openings')} <ArrowUpRight className="h-4 w-4" /></Link>
            </div>
          </div>
        </div>
      </section>

      {/* Approach */}
      <section className="bg-sidebar border-y">
        <div className="mx-auto max-w-7xl px-5 py-24 grid gap-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('How we work')}</p>
            <h2 className="mt-3 text-4xl md:text-5xl font-light leading-tight">{t('A partner,')} <br />{t('not a job board.')}</h2>
          </div>
          <ol className="md:col-span-8 grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.t} className="group">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <span className="h-px flex-1 bg-border transition-all group-hover:bg-clay" />
                  <s.icon className="h-5 w-5 text-clay transition group-hover:-translate-y-1" />
                </div>
                <h3 className="mt-4 text-2xl">{t(s.t)}</h3>
                <p className="mt-2 text-foreground/70 leading-relaxed">{t(s.b)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b bg-card">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-2 md:items-center">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('Career Development Program')}</p>
            <h2 className="mt-3 text-4xl font-light md:text-5xl">{t('Turning ambitions into')} <em className="text-clay">{t('achievements.')}</em></h2>
            <p className="mt-5 leading-relaxed text-muted-foreground">{t('Jusoor connects Syrian youth with quality work opportunities and develops new pathways to employment, while building the skills to launch and advance careers.')}</p>
            <Link href="/career-development-program" className="mt-7 inline-flex items-center gap-2 rounded-full bg-clay px-5 py-3 text-sm font-medium text-primary-foreground">{t('Explore the program')} <ArrowUpRight className="h-4 w-4" /></Link>
          </div>
          <div>
            <div className="grid grid-cols-3 gap-3">
              {[['28', 'employment opportunities secured'], ['185', 'community members'], ['57%', 'women’s participation']].map(([value, label]) => <div key={label} className="rounded-2xl border bg-background p-4"><p className="font-display text-3xl">{value}</p><p className="mt-2 text-xs text-muted-foreground">{t(label)}</p></div>)}
            </div>
            <p className="mt-3 text-xs text-muted-foreground">{t('Outcomes as reported on')} <a href="https://www.jusoor.ngo/career-development-program" target="_blank" rel="noopener noreferrer" className="underline">{t('Jusoor’s program page')}</a>.</p>
          </div>
        </div>
      </section>
      {/* Open roles */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t('Currently open')}</p>
            <h2 className="mt-3 text-4xl font-light">{t('Roles waiting for the right person')}</h2>
          </div>
           <Link href="/jobs" className="hidden sm:inline-flex text-sm border-b border-current">{t('All openings')}</Link>
        </div>
        <div className="mt-10 divide-y border-y">
          {jobs.isLoading && [0, 1, 2].map((i) => <div key={i} className="py-6"><Skeleton className="h-6 w-1/2" /></div>)}
          {!jobs.isLoading && open.length === 0 && <p className="py-10 text-muted-foreground">{t('No open roles right now. Check back soon.')}</p>}
          {open.map((j) => (
            <Link key={j.id} href={`/jobs/${j.id}`} data-testid={`link-home-job-${j.id}`} className="group flex flex-col gap-2 py-6 md:flex-row md:items-center md:gap-8">
              <span className="font-display text-2xl md:text-3xl font-light md:w-1/2 transition group-hover:text-clay group-hover:translate-x-1">{j.title}</span>
              <span className="text-muted-foreground md:flex-1">{j.company} · {j.location}</span>
              <span className="flex items-center gap-3"><CategoryTag c={j.category} /><span className="font-mono text-xs">{t(j.type)}</span><ArrowUpRight className="h-5 w-5 opacity-0 transition group-hover:opacity-100" /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section className="mx-auto max-w-7xl px-5">
        <div className="rounded-[2.5rem] bg-ink text-sand p-8 md:p-14">
          <div className="grid gap-10 md:grid-cols-2 md:items-center">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-saffron">{t('Private by design')}</p>
              <h2 className="mt-3 text-4xl md:text-5xl font-light leading-tight">{t('Seen by the right people,')} <em className="text-saffron">{t('and no one else.')}</em></h2>
              <p className="mt-5 text-sand/70 max-w-md">{t('There is no public directory of people here. A profile only travels as far as the roles its owner chooses to apply for.')}</p>
              <Link href={startHref} data-testid="link-privacy-start" className="mt-8 inline-flex rounded-full bg-saffron px-6 py-3 text-ink font-medium transition hover:-translate-y-0.5">{signedIn ? t('Open your workspace') : t('Join Jusoor')}</Link>
            </div>
            <ul className="grid gap-3">
              {[
                { icon: Lock, t: 'Your profile', b: 'Visible to you, employers you apply to, and Jusoor recruiters.' },
                { icon: Users, t: 'Your application', b: 'Your cover note goes to that hiring team only. Withdraw any time.' },
                { icon: EyeOff, t: 'Hiring notes', b: "Employers' internal notes stay internal. Open roles are the only public listings." },
              ].map((x) => (
                <li key={x.t} className="group flex gap-4 rounded-2xl border border-sand/15 p-5 transition hover:bg-sand/5 hover:-translate-y-0.5">
                  <x.icon className="h-5 w-5 shrink-0 text-saffron transition group-hover:-translate-y-0.5" />
                  <div><p className="font-medium">{t(x.t)}</p><p className="text-sm text-sand/65">{t(x.b)}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 pt-20"><DemoNotice /></section>
    </div>
  );
}
