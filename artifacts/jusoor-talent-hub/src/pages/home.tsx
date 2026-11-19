import { Link } from 'wouter';
import { ArrowUpRight, Compass, Handshake, Route as RouteIcon, Users } from 'lucide-react';
import { useGetSummary, getGetSummaryQueryKey, useListJobs, getListJobsQueryKey, useListTalents, getListTalentsQueryKey } from '@workspace/api-client-react';
import { Skeleton } from '@/components/ui/skeleton';
import { CategoryTag, Monogram } from '@/components/bits';
import { CATEGORIES, POLL } from '@/lib/jusoor';
import { useAuth } from '@clerk/react';
import { useAccount } from '@/lib/account-context';

const STEPS = [
  { icon: Compass, t: 'We listen first', b: 'Every engagement starts with a conversation about the work itself — the team, the pace, what success looks like at month six.' },
  { icon: Users, t: 'We introduce people, not stacks', b: 'A short, considered list of professionals whose experience and ambitions actually line up with the role.' },
  { icon: RouteIcon, t: 'We walk the whole bridge', b: 'From first application to offer, every stage is tracked openly so nobody is left wondering where things stand.' },
  { icon: Handshake, t: 'We stay honest', b: "If it isn't the right fit, we say so early. Good matches are built on clear expectations on both sides." },
];

export default function Home() {
  const { isSignedIn } = useAuth();
  const { account } = useAccount();
  const summary = useGetSummary({ query: { queryKey: getGetSummaryQueryKey(), enabled: !!isSignedIn, refetchInterval: POLL } });
  const jobs = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const talents = useListTalents({ query: { queryKey: getListTalentsQueryKey(), enabled: !!isSignedIn, refetchInterval: POLL } });
  const open = (jobs.data ?? []).filter((j) => j.status === 'Open').slice(0, 4);
  const people = (talents.data ?? []).slice(0, 6);

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 pt-14 pb-20 md:grid-cols-12 md:pt-20">
          <div className="md:col-span-7 relative z-10">
            <p className="rise font-mono text-[11px] uppercase tracking-[0.25em] text-clay">Jusoor Talent Hub — جسور</p>
            <h1 className="rise mt-5 text-[clamp(2.8rem,7vw,6.2rem)] font-light leading-[0.95] tracking-tight" style={{ animationDelay: '80ms' }}>
              Every great hire <br />is a <em className="font-normal text-clay">bridge</em> <br />two people cross.
            </h1>
            <p className="rise mt-7 max-w-xl text-lg text-foreground/75 leading-relaxed" style={{ animationDelay: '160ms' }}>
              We connect ambitious professionals with employers who will help them grow — and keep the whole journey visible, from first introduction to signed offer.
            </p>
            <div className="rise mt-9 flex flex-wrap gap-3" style={{ animationDelay: '240ms' }}>
              <Link href={isSignedIn ? '/talent' : '/sign-up'} data-testid="link-hero-talent" className="group inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sand transition hover:-translate-y-0.5 hover:shadow-lg">
                {isSignedIn ? account?.role === 'talent' ? 'View your profile' : 'Meet the talent' : 'Join Jusoor'} <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
              <Link href="/jobs" data-testid="link-hero-jobs" className="inline-flex items-center gap-2 rounded-full border border-ink/20 bg-card/60 px-6 py-3 transition hover:bg-card hover:-translate-y-0.5">
                Browse openings
              </Link>
            </div>
          </div>
          <div className="md:col-span-5 relative rise" style={{ animationDelay: '200ms' }}>
            <div className="drift relative aspect-[4/5] overflow-hidden rounded-[2.5rem] rounded-tl-[9rem] border shadow-xl">
              <img src={`${import.meta.env.BASE_URL}hero-bridge.jpg`} alt="Illustration of two people crossing a stone bridge at golden hour" className="h-full w-full object-cover" />
            </div>
            <div className="absolute -bottom-6 -left-4 md:-left-10 rounded-2xl border bg-card/95 p-4 shadow-lg backdrop-blur w-60">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{isSignedIn ? 'Your Jusoor activity' : 'Built around people'}</p>
              {!isSignedIn ? <Link href="/sign-up" className="mt-2 inline-flex text-sm text-clay underline">Create your account</Link> : summary.isLoading ? <Skeleton className="mt-2 h-8 w-32" /> : summary.data ? (
                <div className="mt-2 flex gap-5">
                  <div><p className="font-display text-3xl" data-testid="text-hero-talents">{summary.data.talents}</p><p className="text-xs text-muted-foreground">profiles</p></div>
                  <div><p className="font-display text-3xl" data-testid="text-hero-openjobs">{summary.data.openJobs}</p><p className="text-xs text-muted-foreground">open roles</p></div>
                </div>
              ) : <p className="mt-2 text-xs text-muted-foreground">Counts unavailable right now.</p>}
            </div>
          </div>
        </div>
        {/* category marquee */}
        <div className="border-y bg-ink text-sand overflow-hidden py-4">
          <div className="marquee flex w-max gap-12 whitespace-nowrap font-display text-2xl italic font-light">
            {[...Array(4)].flatMap((_, k) => CATEGORIES.map((c) => <span key={`${k}-${c}`} className="flex items-center gap-12">{c}<span className="text-saffron not-italic">/</span></span>))}
          </div>
        </div>
      </section>

      {/* Two sides */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="grid gap-6 md:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-[2rem] bg-clay p-8 md:p-12 text-primary-foreground">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] opacity-80">For professionals</p>
            <h2 className="mt-4 text-4xl md:text-5xl font-light leading-tight">Your next chapter, <em>described properly.</em></h2>
            <p className="mt-5 max-w-md opacity-90">A profile that speaks to what you're great at and where you want to go — category, skills, experience, and whether you're available now or just open to the right offer.</p>
            <Link href="/talent" className="mt-8 inline-flex items-center gap-2 border-b border-current pb-0.5 hover:gap-3 transition-all">Explore the directory <ArrowUpRight className="h-4 w-4" /></Link>
          </div>
          <div className="rounded-[2rem] border bg-card p-8 md:p-12">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">For employers</p>
            <h2 className="mt-4 text-4xl font-light leading-tight">Post a role. See who fits.</h2>
            <p className="mt-5 text-muted-foreground">Share an opening, receive applications from profiled talent, and move each candidate through a clear six-stage pipeline.</p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {['Applied', 'Shortlisted', 'Interview', 'Offer', 'Hired'].map((s, i) => (
                <span key={s} className="flex items-center gap-1.5 text-sm">
                  <span className="rounded-full bg-muted px-3 py-1">{s}</span>{i < 4 && <span className="text-clay">—</span>}
                </span>
              ))}
            </div>
            <Link href="/jobs" className="mt-8 inline-flex items-center gap-2 border-b border-current pb-0.5 hover:gap-3 transition-all">See openings <ArrowUpRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      {/* Approach */}
      <section className="bg-sidebar border-y">
        <div className="mx-auto max-w-7xl px-5 py-24 grid gap-14 md:grid-cols-12">
          <div className="md:col-span-4">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">How we work</p>
            <h2 className="mt-3 text-4xl md:text-5xl font-light leading-tight">A partner, <br />not a job board.</h2>
          </div>
          <ol className="md:col-span-8 grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.t} className="group">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                  <span className="h-px flex-1 bg-border transition-all group-hover:bg-clay" />
                  <s.icon className="h-5 w-5 text-clay transition group-hover:-translate-y-1" />
                </div>
                <h3 className="mt-4 text-2xl">{s.t}</h3>
                <p className="mt-2 text-foreground/70 leading-relaxed">{s.b}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Career Development Program */}
      <section className="border-b bg-card">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 md:grid-cols-12 md:items-center md:py-24">
          <div className="md:col-span-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">Career Development Program</p>
            <h2 className="mt-3 max-w-xl text-4xl font-light leading-tight md:text-5xl">
              Turning ambitions into <em className="text-clay">achievements.</em>
            </h2>
            <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">
              Jusoor connects Syrian youth with quality work opportunities and develops new pathways to employment, while building the skills to launch and advance careers.
            </p>
            <Link href="/career-development-program" className="mt-7 inline-flex items-center gap-2 rounded-full bg-clay px-5 py-3 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5">
              Explore the program <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="md:col-span-6">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border bg-background p-4 sm:p-5">
                <p className="font-display text-3xl font-light sm:text-4xl">28</p>
                <p className="mt-2 text-xs leading-snug text-muted-foreground sm:text-sm">employment opportunities secured</p>
              </div>
              <div className="rounded-2xl border bg-background p-4 sm:p-5">
                <p className="font-display text-3xl font-light sm:text-4xl">185</p>
                <p className="mt-2 text-xs leading-snug text-muted-foreground sm:text-sm">community members</p>
              </div>
              <div className="rounded-2xl border bg-background p-4 sm:p-5">
                <p className="font-display text-3xl font-light sm:text-4xl">57%</p>
                <p className="mt-2 text-xs leading-snug text-muted-foreground sm:text-sm">women’s participation</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Outcomes as reported on <a href="https://www.jusoor.ngo/career-development-program" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-foreground">Jusoor’s program page</a>.
            </p>
          </div>
        </div>
      </section>

      {/* Open roles */}
      <section className="mx-auto max-w-7xl px-5 py-24">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">Currently open</p>
            <h2 className="mt-3 text-4xl font-light">Roles waiting for the right person</h2>
          </div>
          <Link href="/jobs" className="hidden sm:inline-flex text-sm border-b border-current">All openings</Link>
        </div>
        <div className="mt-10 divide-y border-y">
          {jobs.isLoading && [0, 1, 2].map((i) => <div key={i} className="py-6"><Skeleton className="h-6 w-1/2" /></div>)}
          {!jobs.isLoading && open.length === 0 && <p className="py-10 text-muted-foreground">No open roles right now. <Link href="/jobs" className="text-clay underline">Explore openings</Link>.</p>}
          {open.map((j) => (
            <Link key={j.id} href={`/jobs/${j.id}`} data-testid={`link-home-job-${j.id}`} className="group flex flex-col gap-2 py-6 md:flex-row md:items-center md:gap-8">
              <span className="font-display text-2xl md:text-3xl font-light md:w-1/2 transition group-hover:text-clay group-hover:translate-x-1">{j.title}</span>
              <span className="text-muted-foreground md:flex-1">{j.company} · {j.location}</span>
              <span className="flex items-center gap-3"><CategoryTag c={j.category} /><span className="font-mono text-xs">{j.type}</span><ArrowUpRight className="h-5 w-5 opacity-0 transition group-hover:opacity-100" /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* People */}
      {isSignedIn && <section className="mx-auto max-w-7xl px-5">
        <div className="rounded-[2.5rem] bg-ink text-sand p-8 md:p-14">
          <div className="grid gap-10 md:grid-cols-2 md:items-center">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-saffron">In the directory</p>
              <h2 className="mt-3 text-4xl md:text-5xl font-light leading-tight">People with somewhere <em className="text-saffron">to go.</em></h2>
              <p className="mt-5 text-sand/70 max-w-md">Explore professionals who have chosen to share their experience with the Jusoor community.</p>
              <Link href="/talent" className="mt-8 inline-flex rounded-full bg-saffron px-6 py-3 text-ink font-medium transition hover:-translate-y-0.5">Open the directory</Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {talents.isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-2xl bg-sand/10" />)}
              {people.map((t) => (
                <Link key={t.id} href={`/talent/${t.id}`} className="group rounded-2xl border border-sand/15 p-4 transition hover:bg-sand/5 hover:-translate-y-1">
                  <Monogram name={t.name} size="sm" />
                  <p className="mt-3 font-medium truncate">{t.name}</p>
                  <p className="text-xs text-sand/60 truncate">{t.role}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>}
    </div>
  );
}
