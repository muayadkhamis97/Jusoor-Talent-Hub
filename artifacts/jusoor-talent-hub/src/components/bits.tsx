import { type ReactNode, useState } from 'react';
import { AlertTriangle, RotateCw, ShieldAlert } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { CATEGORY_TONE, initials } from '@/lib/jusoor';
import { useLanguage } from '@/lib/language';

const MONO_TONES = ['bg-clay text-primary-foreground', 'bg-ink text-sand', 'bg-saffron text-ink', 'bg-[hsl(160_30%_38%)] text-sand', 'bg-[hsl(340_35%_45%)] text-sand'];

export function Monogram({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const tone = MONO_TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % MONO_TONES.length];
  const s = size === 'lg' ? 'h-24 w-24 text-3xl' : size === 'sm' ? 'h-9 w-9 text-xs' : 'h-14 w-14 text-lg';
  return (
    <div className={cn('shrink-0 grid place-items-center rounded-full font-display font-semibold tracking-tight', tone, s, className)} aria-hidden>
      {initials(name)}
    </div>
  );
}

export function CategoryTag({ c }: { c: string }) {
  const { t } = useLanguage();
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide', CATEGORY_TONE[c] ?? 'bg-muted')}>{t(c)}</span>;
}

export function DemoNotice({ compact }: { compact?: boolean }) {
  const { t } = useLanguage();
  return (
    <div data-testid="notice-privacy" className={cn('flex items-start gap-3 rounded-xl border border-dashed border-clay/40 bg-accent/50 text-sm', compact ? 'p-3' : 'p-4')}>
      <ShieldAlert className="h-4 w-4 mt-0.5 text-clay shrink-0" />
      <p className="text-foreground/80">
        <strong className="font-semibold">{t('Private by design.')}</strong> {t("Talent profiles are seen only by their owner, employers they apply to, and Jusoor recruiters. A candidate's cover note goes to the hiring team; the hiring team's notes stay internal. Open roles are public.")}{!compact && ` ${t('A few older example records from the original demo remain for illustration.')}`}
      </p>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useLanguage();
  return (
    <div className="rounded-2xl border bg-card p-8 text-center rise">
      <AlertTriangle className="mx-auto h-6 w-6 text-destructive" />
      <p className="mt-3 font-display text-xl">{t("That didn't load.")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t(message)}</p>
      <button data-testid="button-retry" onClick={onRetry} className="mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted transition">
        <RotateCw className="h-3.5 w-3.5" /> {t('Try again')}
      </button>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="relative overflow-hidden rounded-2xl border border-dashed bg-card/60 px-6 py-14 text-center rise">
      <svg viewBox="0 0 200 60" className="mx-auto h-12 w-40 text-clay/50" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M5 55 Q100 -15 195 55" /><path d="M5 55 H195" strokeDasharray="4 6" />
      </svg>
      <p className="mt-4 font-display text-2xl">{t(title)}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{t(body)}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function CardSkeletons({ n = 6 }: { n?: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="rounded-2xl border bg-card p-5 space-y-3">
          <div className="flex gap-3"><Skeleton className="h-14 w-14 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-3 w-1/2" /></div></div>
          <Skeleton className="h-3 w-full" /><Skeleton className="h-3 w-4/5" />
        </div>
      ))}
    </div>
  );
}

export function ConfirmDelete({
  open, onOpenChange, title, description, onConfirm, confirmLabel = 'Delete permanently', busyLabel = 'Deleting…', cancelLabel = 'Keep it',
}: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; onConfirm: () => Promise<unknown>; confirmLabel?: string; busyLabel?: string; cancelLabel?: string }) {
  const [busy, setBusy] = useState(false);
  const { t } = useLanguage();
  return (
    <AlertDialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-2xl">{t(title)}</AlertDialogTitle>
          <AlertDialogDescription asChild><div className="text-sm text-muted-foreground space-y-2">{description}</div></AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete" disabled={busy} className="rounded-full">{t(cancelLabel)}</AlertDialogCancel>
          <AlertDialogAction
            data-testid="button-confirm-delete"
            disabled={busy}
            className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={async (e) => {
              e.preventDefault();
              setBusy(true);
              try { await onConfirm(); onOpenChange(false); } catch { /* caller toasts */ } finally { setBusy(false); }
            }}
          >
            {busy ? t(busyLabel) : t(confirmLabel)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: ReactNode; children?: ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between rise">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">{t(eyebrow)}</p>
        <h1 className="mt-2 text-4xl md:text-5xl font-light tracking-tight leading-[1.05]">{title}</h1>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
