import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { MapPin, Plus, Search } from 'lucide-react';
import { useListTalents, getListTalentsQueryKey } from '@workspace/api-client-react';
import { CardSkeletons, CategoryTag, DemoNotice, EmptyState, ErrorState, Monogram, PageHead } from '@/components/bits';
import { TalentDialog } from '@/components/forms';
import { AVAIL_DOT, AVAILABILITY, CATEGORIES, POLL, errMsg } from '@/lib/jusoor';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account';

export default function TalentPage() {
  const { data, isLoading, error, refetch } = useListTalents({ query: { queryKey: getListTalentsQueryKey(), refetchInterval: POLL } });
  const { role, can } = useAccount();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [avail, setAvail] = useState('All');
  const [open, setOpen] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((t) =>
      (cat === 'All' || t.category === cat) &&
      (avail === 'All' || t.availability === avail) &&
      (!s || [t.name, t.role, t.location, t.bio, ...t.skills].join(' ').toLowerCase().includes(s)));
  }, [data, q, cat, avail]);

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16 space-y-10">
      <PageHead eyebrow={role === 'candidate' ? 'Your profiles' : role === 'employer' ? 'Your applicants' : 'Talent directory'}
        title={role === 'candidate' ? <>The version of you <em className="text-clay">employers meet.</em></> : role === 'employer' ? <>People who chose <em className="text-clay">your roles.</em></> : <>Professionals, <em className="text-clay">ready to cross.</em></>}>
        {can.createTalent && <button data-testid="button-add-talent" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">
          <Plus className="h-4 w-4" /> {role === 'candidate' ? 'New profile' : 'Add profile'}
        </button>}
      </PageHead>

      <div className="space-y-4 rise" style={{ animationDelay: '100ms' }}>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input data-testid="input-search-talent" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, role, skill, or city"
            className="w-full rounded-full border bg-card py-3.5 pl-11 pr-4 text-base outline-none transition focus:border-clay focus:ring-4 focus:ring-clay/10" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {['All', ...CATEGORIES].map((c) => (
            <button key={c} data-testid={`filter-category-${c}`} onClick={() => setCat(c)}
              className={cn('rounded-full border px-3.5 py-1.5 text-sm transition', cat === c ? 'bg-ink text-sand border-ink' : 'bg-card hover:border-foreground/30')}>{c}</button>
          ))}
          <span className="mx-1 h-5 w-px bg-border hidden sm:block" />
          <select data-testid="filter-availability" value={avail} onChange={(e) => setAvail(e.target.value)} className="rounded-full border bg-card px-3.5 py-1.5 text-sm outline-none">
            <option value="All">Any availability</option>
            {AVAILABILITY.map((a) => <option key={a}>{a}</option>)}
          </select>
          {data && <span className="ml-auto font-mono text-xs text-muted-foreground" data-testid="text-talent-count">{list.length} of {data.length}</span>}
        </div>
      </div>

      {isLoading ? <CardSkeletons /> : error ? <ErrorState message={errMsg(error)} onRetry={() => refetch()} /> :
        list.length === 0 ? (
          <EmptyState title={data?.length ? 'No one matches that yet' : role === 'employer' ? 'No applicants yet' : role === 'candidate' ? 'You have no profile yet' : 'The directory is empty'}
            body={data?.length ? 'Try a broader search or clear the filters.' : role === 'employer' ? 'When someone applies to one of your openings, their profile appears here.' : role === 'candidate' ? 'Create a private profile, then apply to open roles.' : 'No profiles have been created yet.'}
            action={data?.length ? <button onClick={() => { setQ(''); setCat('All'); setAvail('All'); }} className="rounded-full border px-4 py-2 text-sm">Clear filters</button>
              : can.createTalent ? <button onClick={() => setOpen(true)} className="rounded-full bg-clay px-5 py-2 text-sm text-primary-foreground">Create profile</button> : undefined} />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((t, i) => (
              <Link key={t.id} href={`/talent/${t.id}`} data-testid={`card-talent-${t.id}`}
                className="rise group relative flex flex-col rounded-2xl border bg-card p-5 transition duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-clay/40"
                style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}>
                <div className="flex items-start gap-4">
                  <Monogram name={t.name} className="transition-transform duration-500 group-hover:rotate-[-6deg]" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-xl leading-tight truncate">{t.name}</p>
                    <p className="text-sm text-foreground/70 truncate">{t.role}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{t.location}</p>
                  </div>
                </div>
                <p className="mt-4 line-clamp-2 text-sm text-muted-foreground min-h-[2.5rem]">{t.bio || 'No bio yet.'}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {t.skills.slice(0, 4).map((s) => <span key={s} className="rounded-md bg-muted px-2 py-0.5 text-xs">{s}</span>)}
                  {t.skills.length > 4 && <span className="px-1 text-xs text-muted-foreground">+{t.skills.length - 4}</span>}
                </div>
                <div className="mt-5 flex items-center justify-between border-t pt-4 text-xs">
                  <CategoryTag c={t.category} />
                  <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', AVAIL_DOT[t.availability])} />{t.availability}</span>
                  <span className="font-mono text-muted-foreground">{t.experience} yrs</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      <DemoNotice />
      {can.createTalent && <TalentDialog open={open} onOpenChange={setOpen} />}
    </div>
  );
}
