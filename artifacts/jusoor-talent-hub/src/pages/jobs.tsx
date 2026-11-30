import { useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ArrowUpRight, Plus, Search } from 'lucide-react';
import { useListJobs, getListJobsQueryKey } from '@workspace/api-client-react';
import { CardSkeletons, CategoryTag, DemoNotice, EmptyState, ErrorState, PageHead } from '@/components/bits';
import { JobDialog } from '@/components/forms';
import { CATEGORIES, JOB_TYPES, POLL, ago, errMsg } from '@/lib/jusoor';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account';
import { useLanguage } from '@/lib/language';

export default function JobsPage() {
  const { t, language } = useLanguage();
  const { data, isLoading, error, refetch } = useListJobs({ query: { queryKey: getListJobsQueryKey(), refetchInterval: POLL } });
  const { can } = useAccount();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [type, setType] = useState('All');
  const [status, setStatus] = useState<'Open' | 'Closed' | 'All'>('Open');
  const [open, setOpen] = useState(false);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((j) =>
      (cat === 'All' || j.category === cat) && (type === 'All' || j.type === type) && (status === 'All' || j.status === status) &&
      (!s || [j.title, j.company, j.location, j.description].join(' ').toLowerCase().includes(s)));
  }, [data, q, cat, type, status]);

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16 space-y-10">
      <PageHead eyebrow="Openings" title={<>{t('Work worth')} <em className="text-clay">{t('crossing for.')}</em></>}>
        {can.createJob && <button data-testid="button-add-job" onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">
          <Plus className="h-4 w-4" /> {t('Post opening')}
        </button>}
      </PageHead>

      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto_auto] rise" style={{ animationDelay: '100ms' }}>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input data-testid="input-search-jobs" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search title, company, location')}
            className="w-full rounded-full border bg-card py-3 pl-11 pr-4 outline-none transition focus:border-clay focus:ring-4 focus:ring-clay/10" />
        </div>
        <select data-testid="filter-job-category" value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-full border bg-card px-4 py-3 text-sm outline-none">
          <option value="All">{t('All categories')}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
        </select>
        <select data-testid="filter-job-type" value={type} onChange={(e) => setType(e.target.value)} className="rounded-full border bg-card px-4 py-3 text-sm outline-none">
          <option value="All">{t('All types')}</option>{JOB_TYPES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
        </select>
        <div className="flex rounded-full border bg-card p-1">
          {(['Open', 'Closed', 'All'] as const).map((s) => (
            <button key={s} data-testid={`filter-status-${s.toLowerCase()}`} onClick={() => setStatus(s)} className={cn('rounded-full px-4 py-2 text-sm transition', status === s ? 'bg-ink text-sand' : 'text-muted-foreground')}>{t(s)}</button>
          ))}
        </div>
      </div>

      {isLoading ? <CardSkeletons n={4} /> : error ? <ErrorState message={errMsg(error)} onRetry={() => refetch()} /> :
        list.length === 0 ? (
          <EmptyState title={data?.length ? 'Nothing matches those filters' : 'No openings yet'}
            body={data?.length ? 'Loosen the filters or check closed roles.' : 'New roles are added regularly. Check back soon.'}
            action={can.createJob ? <button onClick={() => setOpen(true)} className="rounded-full bg-clay px-5 py-2 text-sm text-primary-foreground">{t('Post opening')}</button> : undefined} />
        ) : (
          <div className="space-y-3">
            {list.map((j, i) => (
              <Link key={j.id} href={`/jobs/${j.id}`} data-testid={`card-job-${j.id}`}
                className={cn('rise group flex flex-col gap-4 rounded-2xl border bg-card p-5 transition duration-300 hover:shadow-lg hover:border-clay/40 md:flex-row md:items-center md:p-6', j.status === 'Closed' && 'opacity-70')}
                style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}>
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white text-sm font-medium text-muted-foreground">
                    {j.companyLogoUrl ? <img src={`${import.meta.env.BASE_URL.replace(/\/$/, '')}${j.companyLogoUrl}`} alt="" className="h-full w-full object-contain p-1" /> : j.company.slice(0, 1).toUpperCase()}
                  </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <CategoryTag c={j.category} />
                    <span className="font-mono text-[11px] text-muted-foreground">{t(j.type)}</span>
                    {j.canManage && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px]">{t('Yours')}</span>}
                    {j.status === 'Closed' && <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{t('Closed')}</span>}
                  </div>
                  <p className="mt-2 font-display text-2xl md:text-3xl font-light transition group-hover:text-clay">{j.title}</p>
                  <p className="mt-1 text-sm text-foreground/70">{j.company} · {j.location}{j.salary && <> · <span className="font-mono text-xs">{j.salary}</span></>}</p>
                </div>
                </div>
                <div className="flex items-center gap-6 md:justify-end">
                  {j.canManage && <div className="text-right" data-testid={`text-app-count-${j.id}`}><p className="font-display text-2xl">{j.applicationCount}</p><p className="text-[11px] text-muted-foreground">{t('applications')}</p></div>}
                  <p className="hidden sm:block text-xs text-muted-foreground w-24 text-right">{ago(j.createdAt, language)}</p>
                  <span className="grid h-11 w-11 place-items-center rounded-full border transition group-hover:bg-clay group-hover:text-primary-foreground group-hover:border-clay group-hover:rotate-45"><ArrowUpRight className="h-4 w-4" /></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      <DemoNotice />
      {can.createJob && <JobDialog open={open} onOpenChange={setOpen} />}
    </div>
  );
}
