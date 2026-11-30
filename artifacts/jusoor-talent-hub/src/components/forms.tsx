import { type ReactNode, useEffect, useState } from 'react';
import { Download, FileText, ImagePlus, Upload, X } from 'lucide-react';
import {
  useCreateTalent, useUpdateTalent, useCreateJob, useUpdateJob, useCreateApplication, useListTalents, getListTalentsQueryKey,
  useRequestTalentCvUpload, useCompleteTalentCvUpload, useRequestTalentPhotoUpload, useCompleteTalentPhotoUpload,
  type Talent, type Job, type TalentInput, type JobInput,
} from '@workspace/api-client-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { AVAILABILITY, CATEGORIES, JOB_TYPES, errMsg, useInvalidateAll } from '@/lib/jusoor';
import { Link } from 'wouter';
import { Monogram } from '@/components/bits';
import { useAccount } from '@/lib/account';
import { useLanguage } from '@/lib/language';

export const fieldCls = 'w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm outline-none transition focus:border-clay focus:ring-2 focus:ring-clay/20';

export function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  const { t } = useLanguage();
  const skillLabel = label.match(/^Skills \((\d+\/15)\)$/);
  return (
    <label className="block">
      <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{skillLabel ? `${t('Skills')} (${skillLabel[1]})` : t(label)}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted-foreground">{t(hint)}</span>}
      {error && <span className="mt-1 block text-xs text-destructive">{t(error)}</span>}
    </label>
  );
}

function Submit({ busy, disabled = false, children }: { busy: boolean; disabled?: boolean; children: ReactNode }) {
  const { t } = useLanguage();
  return (
    <button data-testid="button-submit" type="submit" disabled={busy || disabled}
      className="w-full sm:w-auto rounded-full bg-clay px-6 py-2.5 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60 disabled:translate-y-0">
      {busy ? t('Saving…') : typeof children === 'string' ? t(children) : children}
    </button>
  );
}

const emptyTalent: TalentInput = { name: '', role: '', location: '', category: 'Design', skills: [], experience: 0, bio: '', availability: 'Available' };

export function TalentDialog({ open, onOpenChange, talent, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; talent?: Talent; onSaved?: (t: Talent) => void }) {
  const { t } = useLanguage();
  const { role } = useAccount();
  const [v, setV] = useState<TalentInput>(emptyTalent);
  const [exp, setExp] = useState('0');
  const [skill, setSkill] = useState('');
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvError, setCvError] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [cvBusy, setCvBusy] = useState(false);
  const create = useCreateTalent();
  const update = useUpdateTalent();
  const requestCvUpload = useRequestTalentCvUpload();
  const completeCvUpload = useCompleteTalentCvUpload();
  const requestPhotoUpload = useRequestTalentPhotoUpload();
  const completePhotoUpload = useCompleteTalentPhotoUpload();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      const base = talent ? { name: talent.name, role: talent.role, location: talent.location, category: talent.category, skills: [...talent.skills], experience: talent.experience, bio: talent.bio, availability: talent.availability } : emptyTalent;
      setV(base); setExp(String(base.experience)); setSkill(''); setErrs({}); setCvFile(null); setCvError(''); setPhotoFile(null); setPhotoError('');
    }
  }, [open, talent]);

  const addSkill = () => {
    const s = skill.trim().replace(/,$/, '');
    if (!s) return;
     if (v.skills.length >= 15) return setErrs((e) => ({ ...e, skills: 'Up to 15 skills.' }));
    if (!v.skills.some((x) => x.toLowerCase() === s.toLowerCase())) setV({ ...v, skills: [...v.skills, s] });
    setSkill('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = Number(exp);
    const er: Record<string, string> = {};
    if (!v.name.trim()) er.name = 'Name is required.';
    if (!v.role.trim()) er.role = 'Role is required.';
    if (!v.location.trim()) er.location = 'Location is required.';
    if (!Number.isFinite(n) || n < 0 || n > 60 || exp === '') er.experience = 'Between 0 and 60.';
    setErrs(er);
    if (Object.keys(er).length) return;
    setCvError(''); setPhotoError('');
    const data = { ...v, name: v.name.trim(), role: v.role.trim(), location: v.location.trim(), experience: Math.round(n) };
    let saved: Talent;
    try {
      saved = talent ? await update.mutateAsync({ id: talent.id, data }) : await create.mutateAsync({ data });
    } catch (err) {
      toast({ title: t('Could not save profile'), description: t(errMsg(err)), variant: 'destructive' });
      return;
    }
    if (cvFile || photoFile) {
      setCvBusy(true);
      let uploadingAsset: 'cv' | 'photo' = cvFile ? 'cv' : 'photo';
      try {
        if (cvFile) {
          const extension = cvFile.name.toLowerCase().match(/\.[^.]+$/)?.[0];
          const contentType = extension === '.pdf' ? 'application/pdf'
            : extension === '.doc' ? 'application/msword'
            : extension === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : '';
          if (!contentType || cvFile.size < 1 || cvFile.size > 10 * 1024 * 1024) {
            throw new Error('Choose a PDF, DOC, or DOCX file up to 10 MB.');
          }
          const upload = await requestCvUpload.mutateAsync({
            id: saved.id,
            data: { name: cvFile.name, size: cvFile.size, contentType },
          });
          const uploaded = await fetch(upload.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': contentType },
            body: cvFile,
          });
          if (!uploaded.ok) throw new Error('The CV file could not be uploaded. Please try again.');
          await completeCvUpload.mutateAsync({ id: saved.id, data: { uploadId: upload.uploadId } });
        }
        if (photoFile) {
          uploadingAsset = 'photo';
          const extension = photoFile.name.toLowerCase().match(/\.[^.]+$/)?.[0];
          const contentType = extension === '.png' ? 'image/png'
            : extension === '.jpg' || extension === '.jpeg' ? 'image/jpeg'
            : extension === '.webp' ? 'image/webp'
            : '';
          if (!contentType || photoFile.size < 1 || photoFile.size > 5 * 1024 * 1024) {
            throw new Error('Choose a PNG, JPG, or WEBP image up to 5 MB.');
          }
          const upload = await requestPhotoUpload.mutateAsync({
            id: saved.id,
            data: { name: photoFile.name, size: photoFile.size, contentType },
          });
          const uploaded = await fetch(upload.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': contentType },
            body: photoFile,
          });
          if (!uploaded.ok) throw new Error('The profile photo could not be uploaded. Please try again.');
          await completePhotoUpload.mutateAsync({ id: saved.id, data: { uploadId: upload.uploadId } });
        }
      } catch (err) {
        if (uploadingAsset === 'photo') setPhotoError(errMsg(err));
        else setCvError(errMsg(err));
        await invalidate();
        toast({ title: t('Profile saved, file upload failed'), description: t(errMsg(err)), variant: 'destructive' });
        if (!talent) {
          onOpenChange(false);
          onSaved?.(saved);
        }
        return;
      } finally {
        setCvBusy(false);
      }
    }
    try {
      await invalidate();
      const approvalAfterSave = (cvFile || photoFile) && role !== 'admin' ? 'pending' : saved.approvalStatus;
      toast({
        title: t(talent ? 'Profile updated' : 'Profile created'),
        description: approvalAfterSave === 'pending' ? t('Your profile must be approved before you can apply.') : `${saved.name} ${t('is saved privately.')}`,
      });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      toast({ title: t('Profile saved'), description: t(errMsg(err)), variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-light">{t(talent ? 'Edit profile' : 'Add a talent profile')}</DialogTitle>
          <DialogDescription>{t('Creates a private profile, not a login account. Candidate profiles need admin approval before applying. Invite the person separately if they need to sign in.')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" error={errs.name}><input data-testid="input-name" maxLength={120} className={fieldCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder={t('Example: Layla Haddad')} /></Field>
          <Field label="Role" error={errs.role}><input data-testid="input-role" maxLength={120} className={fieldCls} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })} placeholder={t('Senior product designer')} /></Field>
          <Field label="Location" error={errs.location}><input data-testid="input-location" maxLength={120} className={fieldCls} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} placeholder={t('City, or Remote')} /></Field>
          <Field label="Years of experience" error={errs.experience}><input data-testid="input-experience" type="number" min={0} max={60} className={fieldCls} value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
          <Field label="Category">
            <select data-testid="select-category" className={fieldCls} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as TalentInput['category'] })}>
               {CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}
            </select>
          </Field>
          <Field label="Availability">
            <select data-testid="select-availability" className={fieldCls} value={v.availability} onChange={(e) => setV({ ...v, availability: e.target.value as TalentInput['availability'] })}>
               {AVAILABILITY.map((c) => <option key={c} value={c}>{t(c)}</option>)}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label={`Skills (${v.skills.length}/15)`} error={errs.skills} hint="Press Enter or comma to add.">
              <div className={cn(fieldCls, 'flex flex-wrap gap-1.5 py-2')}>
                {v.skills.map((s) => (
                  <span key={s} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-xs">
                    {s}
                    <button type="button" aria-label={`${t('Remove')} ${s}`} onClick={() => setV({ ...v, skills: v.skills.filter((x) => x !== s) })}><X className="h-3 w-3" /></button>
                  </span>
                ))}
                <input data-testid="input-skill" className="flex-1 min-w-[120px] bg-transparent outline-none" value={skill}
                  onChange={(e) => setSkill(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkill(); } }}
                  onBlur={addSkill} placeholder={t('Figma, Research…')} />
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Bio" hint={`${v.bio.length}/3000`}>
              <textarea data-testid="input-bio" maxLength={3000} rows={4} className={fieldCls} value={v.bio} onChange={(e) => setV({ ...v, bio: e.target.value })} placeholder={t("What they do best, and what they're looking for next.")} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Profile photo" hint="PNG, JPG, or WEBP up to 5 MB. Only authorized people can see it.">
              <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed p-4">
                {talent?.hasPhoto && (
                  <img src={`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/talents/${talent.id}/photo`}
                    alt={talent.name} className="h-16 w-16 rounded-full border object-cover" />
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition hover:bg-muted">
                  <ImagePlus className="h-4 w-4" />
                  {photoFile ? photoFile.name : t(talent?.hasPhoto ? 'Replace photo' : 'Upload photo')}
                  <input data-testid="input-profile-photo" type="file" className="sr-only"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    disabled={cvBusy || create.isPending || update.isPending}
                    onChange={(e) => { setPhotoFile(e.target.files?.[0] ?? null); setPhotoError(''); }} />
                </label>
                {photoError && <p role="alert" className="w-full text-sm text-destructive">{t(photoError)}</p>}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="CV / résumé" hint="PDF, DOC, or DOCX up to 10 MB. Only authorized people can view it.">
              <div className="rounded-xl border border-dashed p-4">
                {talent?.hasCv && talent.cvName && (
                  <a href={`${import.meta.env.BASE_URL.replace(/\/$/, '')}/api/talents/${talent.id}/cv`} data-testid="link-download-cv"
                    className="mb-3 flex items-center gap-2 text-sm text-clay underline underline-offset-4">
                    <FileText className="h-4 w-4" /> {talent.cvName} <Download className="h-3.5 w-3.5" />
                  </a>
                )}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm transition hover:bg-muted">
                  <Upload className="h-4 w-4" />
                  {cvFile ? cvFile.name : t(talent?.hasCv ? 'Replace CV' : 'Upload CV')}
                  <input data-testid="input-cv" type="file" className="sr-only"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    disabled={cvBusy || create.isPending || update.isPending}
                    onChange={(e) => { setCvFile(e.target.files?.[0] ?? null); setCvError(''); }} />
                </label>
                {cvError && <p role="alert" className="mt-2 text-sm text-destructive">{t(cvError)}</p>}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2 flex justify-end"><Submit busy={create.isPending || update.isPending || cvBusy}>{talent ? t('Save changes') : t('Add profile')}</Submit></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const emptyJob: JobInput = { title: '', company: '', location: '', type: 'Full-time', category: 'Engineering', salary: '', description: '', status: 'Open' };

export function JobDialog({ open, onOpenChange, job, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; job?: Job; onSaved?: (j: Job) => void }) {
  const { t } = useLanguage();
  const [v, setV] = useState<JobInput>(emptyJob);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const create = useCreateJob();
  const update = useUpdateJob();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();

  useEffect(() => {
    if (open) {
      setV(job ? { title: job.title, company: job.company, location: job.location, type: job.type, category: job.category, salary: job.salary, description: job.description, status: job.status } : emptyJob);
      setErrs({});
    }
  }, [open, job]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!v.title.trim()) er.title = 'Title is required.';
    if (!v.company.trim()) er.company = 'Company is required.';
    if (!v.location.trim()) er.location = 'Location is required.';
    if (!v.description.trim()) er.description = 'Describe the role.';
    setErrs(er);
    if (Object.keys(er).length) return;
    const data = { ...v, title: v.title.trim(), company: v.company.trim(), location: v.location.trim(), salary: v.salary.trim(), description: v.description.trim() };
    try {
      const saved = job ? await update.mutateAsync({ id: job.id, data }) : await create.mutateAsync({ data });
      await invalidate();
      toast({
        title: t(job ? 'Opening updated' : 'Opening submitted'),
        description: saved.approvalStatus === 'pending' ? t('This opening stays private until an admin approves it.') : `${saved.title} · ${saved.company}`,
      });
      onOpenChange(false);
      onSaved?.(saved);
    } catch (err) {
      toast({ title: t('Could not save opening'), description: t(errMsg(err)), variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-light">{t(job ? 'Edit opening' : 'Post an opening')}</DialogTitle>
          <DialogDescription>{t('Open roles become public after admin approval. Closed roles stay visible only to you and Jusoor recruiters.')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" error={errs.title}><input data-testid="input-title" maxLength={150} className={fieldCls} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder={t('Lead backend engineer')} /></Field>
          <Field label="Company" error={errs.company}><input data-testid="input-company" maxLength={150} className={fieldCls} value={v.company} onChange={(e) => setV({ ...v, company: e.target.value })} placeholder={t('Example Co.')} /></Field>
          <Field label="Location" error={errs.location}><input data-testid="input-job-location" maxLength={120} className={fieldCls} value={v.location} onChange={(e) => setV({ ...v, location: e.target.value })} placeholder={t('Amman / Remote')} /></Field>
          <Field label="Salary (optional)"><input data-testid="input-salary" maxLength={120} className={fieldCls} value={v.salary} onChange={(e) => setV({ ...v, salary: e.target.value })} placeholder={t("Range or 'Competitive'")} /></Field>
          <Field label="Type">
             <select data-testid="select-type" className={fieldCls} value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as JobInput['type'] })}>{JOB_TYPES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
          </Field>
          <Field label="Category">
             <select data-testid="select-job-category" className={fieldCls} value={v.category} onChange={(e) => setV({ ...v, category: e.target.value as JobInput['category'] })}>{CATEGORIES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Status" hint="Closed openings stop accepting applications.">
              <div className="flex gap-2">
                {(['Open', 'Closed'] as const).map((s) => (
                  <button key={s} type="button" data-testid={`toggle-status-${s.toLowerCase()}`} onClick={() => setV({ ...v, status: s })}
                     className={cn('rounded-full border px-4 py-1.5 text-sm transition', v.status === s ? 'bg-ink text-sand border-ink' : 'hover:bg-muted')}>{t(s)}</button>
                ))}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Description" error={errs.description} hint={`${v.description.length}/5000`}>
              <textarea data-testid="input-description" maxLength={5000} rows={6} className={fieldCls} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder={t('The work, the team, and who would thrive here.')} />
            </Field>
          </div>
          <div className="sm:col-span-2 flex justify-end"><Submit busy={create.isPending || update.isPending}>{job ? t('Save changes') : t('Post opening')}</Submit></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ApplyDialog({ open, onOpenChange, job, presetTalentId, existingTalentIds = [] }: { open: boolean; onOpenChange: (o: boolean) => void; job: Job; presetTalentId?: number; existingTalentIds?: number[] }) {
  const { t } = useLanguage();
  const { role, can } = useAccount();
  const { data: talents, isLoading, error: listError } = useListTalents({ query: { queryKey: getListTalentsQueryKey(), enabled: open && can.apply } });
  const approvedTalents = (talents ?? []).filter((talent) => talent.approvalStatus === 'approved');
  const [talentId, setTalentId] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const create = useCreateApplication();
  const invalidate = useInvalidateAll();
  const { toast } = useToast();

  useEffect(() => { if (open) { setTalentId(presetTalentId ?? null); setNotes(''); setError(''); } }, [open, presetTalentId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!talentId) return setError('Choose a talent profile to put forward.');
    if (!approvedTalents.some((talent) => talent.id === talentId)) return setError('Your profile must be approved before you can apply.');
    if (job.status !== 'Open' || job.approvalStatus !== 'approved') return setError('This job is not available for applications.');
    try {
      await create.mutateAsync({ data: { talentId, jobId: job.id, notes: notes.trim() } });
      await invalidate();
      toast({ title: t('Application sent'), description: t('Your application is waiting for admin review.') });
      onOpenChange(false);
    } catch (err) {
      setError(errMsg(err));
      await invalidate();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-3xl font-light">{t(role === 'candidate' ? 'Apply for this role' : 'Put someone forward')}</DialogTitle>
          <DialogDescription>{t('For')} <strong>{job.title}</strong> {t('at')} {job.company}.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {isLoading && <p className="text-sm text-muted-foreground">{t('Loading profiles…')}</p>}
            {listError && <p className="text-sm text-destructive">{t(errMsg(listError))}</p>}
            {talents?.length === 0 && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t(role === 'candidate' ? 'You need a profile before you can apply.' : 'No talent profiles yet.')} <Link href="/workspace" className="text-clay underline">{t('Create one in your workspace')}</Link>.</p>}
            {talents && talents.length > 0 && approvedTalents.length === 0 && <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">{t('Your profile must be approved before you can apply.')}</p>}
            {talents?.some((talent) => talent.approvalStatus === 'pending') && approvedTalents.length > 0 && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">{t('Pending profiles cannot be used for applications.')}</p>}
            {approvedTalents.map((talent) => {
              const applied = existingTalentIds.includes(talent.id);
              return (
                <button type="button" key={talent.id} disabled={applied} data-testid={`option-talent-${talent.id}`} onClick={() => { setTalentId(talent.id); setError(''); }}
                  className={cn('flex w-full items-center gap-3 rounded-xl border p-3 text-left transition', talentId === talent.id ? 'border-clay bg-accent/60 ring-2 ring-clay/20' : 'hover:bg-muted/60', applied && 'opacity-50 cursor-not-allowed')}>
                  <Monogram name={talent.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{talent.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{talent.role} · {talent.location}</p>
                  </div>
                   {applied && <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{t('Already applied')}</span>}
                </button>
              );
            })}
          </div>
          <Field label="Cover note to the hiring team (optional)" hint={`${t('Shared with')} ${job.company} ${t('and Jusoor recruiters.')}`}>
            <textarea data-testid="input-notes" maxLength={3000} rows={3} className={fieldCls} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Why this role, and why now.')} />
          </Field>
          {error && <p data-testid="text-apply-error" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
          <div className="flex justify-end"><Submit busy={create.isPending} disabled={approvedTalents.length === 0 || job.approvalStatus !== 'approved' || job.status !== 'Open'}>{t('Submit application')}</Submit></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
