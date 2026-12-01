import { useQueryClient } from '@tanstack/react-query';
import {
  getListTalentsQueryKey,
  getListJobsQueryKey,
  getListApplicationsQueryKey,
  getGetSummaryQueryKey,
  getListActivityQueryKey,
} from '@workspace/api-client-react';
import { formatDistanceToNow } from 'date-fns';
import { ar } from 'date-fns/locale/ar';
import type { Language } from '@/lib/language';

export const CATEGORIES = [
  'Design', 'Engineering', 'Marketing', 'Product', 'Business',
  'Programming', 'Coding', 'Software Development', 'Data & AI', 'Cybersecurity', 'Information Technology',
  'Finance', 'Human Resources', 'Operations', 'Sales', 'Communications', 'Project Management', 'Education', 'Healthcare',
] as const;
export const AVAILABILITY = ['Available', 'Open to offers', 'Unavailable'] as const;
export const JOB_TYPES = ['Full-time', 'Part-time', 'Contract'] as const;
export const STAGES = ['Applied', 'Shortlisted', 'Interview', 'Offer', 'Hired', 'Rejected'] as const;

export const POLL = 15000;

export const CATEGORY_TONE: Record<string, string> = {
  Design: 'bg-[hsl(340_45%_90%)] text-[hsl(340_45%_30%)]',
  Engineering: 'bg-[hsl(186_35%_86%)] text-[hsl(186_45%_20%)]',
  Marketing: 'bg-[hsl(40_85%_86%)] text-[hsl(32_70%_28%)]',
  Product: 'bg-[hsl(14_70%_88%)] text-[hsl(14_60%_32%)]',
  Business: 'bg-[hsl(160_25%_86%)] text-[hsl(160_35%_24%)]',
};

export const STAGE_TONE: Record<string, string> = {
  Applied: 'bg-muted text-foreground',
  Shortlisted: 'bg-[hsl(40_85%_86%)] text-[hsl(32_70%_28%)]',
  Interview: 'bg-[hsl(186_35%_86%)] text-[hsl(186_45%_20%)]',
  Offer: 'bg-[hsl(14_70%_88%)] text-[hsl(14_60%_32%)]',
  Hired: 'bg-[hsl(160_35%_82%)] text-[hsl(160_45%_20%)]',
  Rejected: 'bg-[hsl(355_40%_90%)] text-[hsl(355_50%_35%)]',
};

export const AVAIL_DOT: Record<string, string> = {
  Available: 'bg-[hsl(160_45%_40%)]',
  'Open to offers': 'bg-saffron',
  Unavailable: 'bg-muted-foreground/50',
};

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '?';
}

export function ago(date: string, language?: Language) {
  try {
    const isArabic = language ? language === 'ar' : typeof document !== 'undefined' && document.documentElement.lang === 'ar';
    const locale = isArabic ? ar : undefined;
    return formatDistanceToNow(new Date(date), { addSuffix: true, locale });
  } catch { return ''; }
}

export function errMsg(e: unknown) {
  if (e instanceof Error) return e.message.replace(/^HTTP \d+[^:]*:\s*/, '');
  return 'Something went wrong.';
}

export function useInvalidateAll() {
  const qc = useQueryClient();
  return () =>
    Promise.all(
      [getListTalentsQueryKey(), getListJobsQueryKey(), getListApplicationsQueryKey(), getGetSummaryQueryKey(), getListActivityQueryKey()].map((queryKey) =>
        qc.invalidateQueries({ queryKey }),
      ),
    );
}
