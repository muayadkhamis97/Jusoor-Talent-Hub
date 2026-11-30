import { useEffect, useRef, useState } from 'react';
import { Link } from 'wouter';
import { Check, Lock, MessageSquareQuote, Trash2, Undo2 } from 'lucide-react';
import { useUpdateApplication, useDeleteApplication, type Application, type ApplicationUpdate } from '@workspace/api-client-react';
import { ConfirmDelete, Monogram } from '@/components/bits';
import { fieldCls } from '@/components/forms';
import { STAGES, STAGE_TONE, ago, errMsg, useInvalidateAll } from '@/lib/jusoor';
import type { Role } from '@/lib/account';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/lib/language';

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

function CoverNote({ app, own }: { app: Application; own: boolean }) {
  const { t } = useLanguage();
  const text = app.coverNote;
  return (
    <div className="mt-5 rounded-xl bg-muted/50 p-4">
      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground"><MessageSquareQuote className="h-3 w-3" /> {t(own ? 'Your cover note' : 'Cover note from the candidate')}</p>
      <p className="mt-2 whitespace-pre-line text-sm text-foreground/80" data-testid={`text-cover-note-${app.id}`}>{text || t(own ? 'You didn’t include a note.' : 'No cover note was included.')}</p>
    </div>
  );
}

export function ApplicationCard({ app, role, index = 0 }: { app: Application; role: Role; index?: number }) {
  const { t } = useLanguage();
  const reviewer = app.canManage;
  const [saved, setSaved] = useState({ stage: app.stage, notes: app.notes });
  const [stage, setStage] = useState(app.stage);
  const [notes, setNotes] = useState(app.notes);
  const [state, setState] = useState<SaveState>('idle');
  const [err, setErr] = useState('');
  const [confirm, setConfirm] = useState(false);
  const update = useUpdateApplication();
  const del = useDeleteApplication();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();
  const dirty = notes !== saved.notes;
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty || state === 'saving';

  // Follow server changes (polling / other tabs) unless the user is mid-edit.
  useEffect(() => {
    if (dirtyRef.current) return;
    setSaved({ stage: app.stage, notes: app.notes });
    setStage(app.stage);
    setNotes(app.notes);
  }, [app.stage, app.notes]);

  useEffect(() => {
    if (state !== 'saved') return;
    const t = setTimeout(() => setState('idle'), 2200);
    return () => clearTimeout(t);
  }, [state]);

  const save = async (data: ApplicationUpdate) => {
    setState('saving'); setErr('');
    try {
      const r = await update.mutateAsync({ id: app.id, data });
      setSaved({ stage: r.stage, notes: r.notes });
      setStage(r.stage); setNotes(r.notes);
      setState('saved');
      void invalidate();
    } catch (e) {
      setStage(saved.stage);
      setState('error'); setErr(errMsg(e));
    }
  };

  const remove = async () => {
    try {
      await del.mutateAsync({ id: app.id });
      await invalidate();
       toast({ title: t(role === 'candidate' ? 'Application withdrawn' : 'Application removed'), description: `${app.talentName} · ${app.jobTitle}` });
    } catch (e) {
       toast({ title: t(role === 'candidate' ? 'Could not withdraw' : 'Could not remove'), description: t(errMsg(e)), variant: 'destructive' });
      throw e;
    }
  };

  return (
    <article data-testid={`card-application-${app.id}`} className="rise rounded-2xl border bg-card p-5 md:p-6 transition hover:shadow-md" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}>
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <Monogram name={app.talentName} size="sm" />
          <div className="min-w-0">
            <Link href={`/talent/${app.talentId}`} data-testid={`link-app-talent-${app.id}`} className="font-medium hover:text-clay transition">{app.talentName}</Link>
            <p className="text-xs text-muted-foreground truncate">{app.talentRole}</p>
             <p className="mt-1 text-sm">{t('for')} <Link href={`/jobs/${app.jobId}`} data-testid={`link-app-job-${app.id}`} className="underline decoration-clay/40 underline-offset-2 hover:text-clay">{app.jobTitle}</Link> <span className="text-muted-foreground">· {app.company}</span></p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono text-[10px] text-muted-foreground">{ago(app.createdAt)}</span>
           <span data-testid={`status-app-${app.id}`} className={cn('rounded-full px-2.5 py-0.5 text-xs transition', STAGE_TONE[stage])}>{t(stage)}</span>
        </div>
      </div>

      {app.approvalStatus !== 'approved' && <p className={cn('mt-4 inline-flex rounded-full px-2.5 py-1 text-xs', app.approvalStatus === 'pending' ? 'bg-amber-100 text-amber-900' : 'bg-destructive/10 text-destructive')}>
        {t(app.approvalStatus === 'pending' ? 'Pending review' : 'Rejected')}
      </p>}
      <CoverNote app={app} own={!reviewer} />
      {reviewer && (
        <>
           <div className="mt-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label={t('Stage')}>
            {STAGES.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={stage === s} data-testid={`button-stage-${app.id}-${s.toLowerCase()}`}
                disabled={state === 'saving' || dirty}
                 title={dirty ? t('Save or discard your notes before changing stage.') : undefined}
                onClick={() => { if (s === stage) return; setStage(s); void save({ stage: s, notes: saved.notes }); }}
                className={cn('rounded-full border px-3 py-1 text-xs transition active:scale-95', stage === s ? 'border-ink bg-ink text-sand' : 'hover:border-clay/50 hover:bg-muted/60', state === 'saving' && 'opacity-60')}>
                 {t(s)}
              </button>
            ))}
          </div>
          <label className="mt-5 block">
             <span className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground"><Lock className="h-3 w-3" /> {t('Internal notes · hidden from the candidate')}</span>
            <textarea data-testid={`input-app-notes-${app.id}`} disabled={state === 'saving'} maxLength={3000} rows={3} className={fieldCls} value={notes} onChange={(e) => { setNotes(e.target.value); if (state === 'error' || state === 'saved') setState('idle'); }}
               placeholder={t('Interview impressions, next steps, anything the team should know.')} />
          </label>
           <p className="mt-1 text-xs text-muted-foreground">{t('Only your team and Jusoor recruiters see these. The candidate sees just their own cover note.')}</p>
        </>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs min-h-[1.25rem]" aria-live="polite" data-testid={`status-save-${app.id}`}>
           {state === 'saving' && <span className="text-muted-foreground">{t('Saving…')}</span>}
           {state === 'saved' && <span className="pop inline-flex items-center gap-1 text-[hsl(160_45%_30%)]"><Check className="h-3.5 w-3.5" /> {t('Saved')}</span>}
           {state === 'error' && <span className="text-destructive">{t('Not saved:')} {t(err)}</span>}
           {state === 'idle' && dirty && <span className="text-clay">{t('Unsaved changes')}</span>}
        </div>
        <div className="flex gap-2">
          {reviewer && dirty && (
            <>
               <button data-testid={`button-discard-notes-${app.id}`} type="button" onClick={() => { setNotes(saved.notes); setState('idle'); }} className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">{t('Discard')}</button>
              <button data-testid={`button-save-notes-${app.id}`} type="button" disabled={state === 'saving'} onClick={() => save({ stage, notes: notes.trim() })}
                 className="pop rounded-full bg-clay px-4 py-1.5 text-xs font-medium text-primary-foreground transition hover:-translate-y-0.5 disabled:opacity-60">{t('Save notes')}</button>
            </>
          )}
          <button data-testid={`button-remove-app-${app.id}`} type="button" onClick={() => setConfirm(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 px-3 py-1.5 text-xs text-destructive transition hover:bg-destructive/10">
             {role === 'candidate' ? <><Undo2 className="h-3 w-3" /> {t('Withdraw')}</> : <><Trash2 className="h-3 w-3" /> {t('Remove')}</>}
          </button>
        </div>
      </div>

      <ConfirmDelete open={confirm} onOpenChange={setConfirm}
         title={role === 'candidate' ? `${t('Withdraw from')} ${app.jobTitle}?` : `${t('Remove')} ${app.talentName}’s ${t('application')}?`}
        description={role === 'candidate'
           ? <><p>{app.company} {t('will no longer see this application or your cover note.')}</p><p>{t('You can apply again later while the role is open.')}</p></>
           : <><p>{t('This removes the application and its internal notes from')} {app.jobTitle}.</p><p>{t('This cannot be undone.')}</p></>}
         confirmLabel={role === 'candidate' ? 'Withdraw application' : 'Remove application'}
         busyLabel={role === 'candidate' ? 'Withdrawing…' : 'Removing…'}
        onConfirm={remove} />
    </article>
  );
}
