import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BriefcaseBusiness, Check, ChevronLeft, ChevronRight, Download, MailPlus, UserPlus, Users, X } from 'lucide-react';
import {
  getGetAdminRoleChangesQueryKey,
  getGetAdminOverviewQueryKey,
  useCreateAdminInvite,
  useDeleteAdminInvite,
  useGetAdminRoleChanges,
  useGetAdminOverview,
  useUpdateAdminAccount,
} from '@workspace/api-client-react';
import { ConfirmDelete, ErrorState, PageHead } from '@/components/bits';
import { AdminApprovals } from '@/components/admin-approvals';
import { TalentDialog } from '@/components/forms';
import { errMsg } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';
import { useLanguage } from '@/lib/language';

import { useAccount } from '@/lib/account';

type Confirmation =
  | { kind: 'invite'; id: number; email: string }
  | { kind: 'account'; userId: string; email: string }
  | { kind: 'role'; userId: string; email: string; from: string; to: MemberRole; isActive: boolean };
type MemberRole = 'admin' | 'recruiter' | 'talent' | 'employer';
type InviteRole = 'admin' | 'recruiter' | 'talent';
const ROLE_CHANGES_PAGE_SIZE = 20;

const roleLabel: Record<string, string> = {
  admin: 'Platform admin',
  recruiter: 'Recruiter',
  talent: 'Talent',
  employer: 'Employer',
  unassigned: 'No platform access',
};

export default function AdminPage() {
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { userId } = useAccount();
  const overview = useGetAdminOverview({ query: { queryKey: getGetAdminOverviewQueryKey(), refetchInterval: 30_000 } });
  const [roleChangesPage, setRoleChangesPage] = useState(1);
  const [roleChangesStaffUserId, setRoleChangesStaffUserId] = useState('');
  const roleChangesParams = {
    page: roleChangesPage,
    pageSize: ROLE_CHANGES_PAGE_SIZE,
    ...(roleChangesStaffUserId ? { staffUserId: roleChangesStaffUserId } : {}),
  };
  const roleChanges = useGetAdminRoleChanges(
    roleChangesParams,
    { query: { queryKey: getGetAdminRoleChangesQueryKey(roleChangesParams), refetchInterval: 30_000, enabled: overview.data?.canManageRecruiters === true } },
  );
  const createInvite = useCreateAdminInvite();
  const deleteInvite = useDeleteAdminInvite();
  const updateAccount = useUpdateAdminAccount();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<InviteRole>('talent');
  const [profileOpen, setProfileOpen] = useState(false);
  const [isExportingRoleChanges, setIsExportingRoleChanges] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, MemberRole>>({});

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetAdminRoleChangesQueryKey() }),
    ]);
  };
  const submitInvite = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await createInvite.mutateAsync({ data: { email: email.trim(), role } });
      setEmail('');
      toast({ title: t('Invitation sent'), description: t(
        role === 'recruiter' ? 'A recruiter invitation was emailed.'
          : role === 'admin' ? 'A platform admin invitation was emailed.'
            : 'A talent invitation was emailed.',
      ) });
      await refresh();
    } catch (error) {
      toast({ title: t('Could not send invitation'), description: t(errMsg(error)), variant: 'destructive' });
    }
  };

  const confirmAction = async () => {
    if (!confirmation) return;
    try {
      if (confirmation.kind === 'invite') {
        await deleteInvite.mutateAsync({ id: confirmation.id });
        toast({ title: t('Invitation cancelled'), description: `${confirmation.email} ${t('can no longer use that invitation link.')}` });
      } else if (confirmation.kind === 'role') {
        await updateAccount.mutateAsync({
          userId: confirmation.userId,
          data: { isActive: confirmation.isActive, role: confirmation.to, confirmRoleChange: true },
        });
        setRoleDrafts((drafts) => { const next = { ...drafts }; delete next[confirmation.userId]; return next; });
        toast({
          title: t('Account type updated'),
          description: `${confirmation.email} · ${t(roleLabel[confirmation.from])} → ${t(roleLabel[confirmation.to])}`,
        });
      } else {
        await updateAccount.mutateAsync({ userId: confirmation.userId, data: { isActive: false } });
        toast({ title: t('Account access disabled'), description: `${confirmation.email} ${t('can no longer use Jusoor.')}` });
      }
      await refresh();
    } catch (error) {
      toast({ title: t('Could not update access'), description: t(errMsg(error)), variant: 'destructive' });
      throw error;
    }
  };

  const restoreAccount = async (userId: string, accountEmail: string) => {
    try {
      await updateAccount.mutateAsync({ userId, data: { isActive: true } });
      toast({ title: t('Account restored'), description: `${accountEmail} ${t('can use Jusoor again.')}` });
      await refresh();
    } catch (error) {
      toast({ title: t('Could not restore account'), description: t(errMsg(error)), variant: 'destructive' });
    }
  };

  const exportRoleChanges = async () => {
    setIsExportingRoleChanges(true);
    try {
      const query = new URLSearchParams();
      if (roleChangesStaffUserId) query.set('staffUserId', roleChangesStaffUserId);
      const queryString = query.toString();
      const response = await fetch(`/api/admin/role-changes/export${queryString ? `?${queryString}` : ''}`, {
        headers: { Accept: 'text/csv' },
      });
      if (!response.ok) {
        const body = await response.text();
        let message = body || response.statusText;
        try {
          const parsed = JSON.parse(body) as { error?: string };
          if (parsed.error) message = parsed.error;
        } catch {
          // The server may return a plain-text error.
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = 'jusoor-role-change-history.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(downloadUrl), 1_000);
    } catch (error) {
      toast({ title: t('Could not download role history'), description: t(errMsg(error)), variant: 'destructive' });
    } finally {
      setIsExportingRoleChanges(false);
    }
  };

  const saveRole = async (userId: string, accountEmail: string, isActive: boolean) => {
    const to = roleDrafts[userId];
    const account = overview.data?.accounts.find((entry) => entry.userId === userId);
    if (!to || !account) return;
    setConfirmation({
      kind: 'role',
      userId,
      email: accountEmail,
      from: account.role === 'admin' && !account.hasAdminAccess ? 'unassigned' : account.role,
      to,
      isActive,
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16 space-y-10">
      <PageHead eyebrow="Platform administration" title={<>{t('A clear view of')} <em className="text-clay">Jusoor.</em></>}>
        <button onClick={() => setProfileOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-medium text-primary-foreground hover:-translate-y-0.5 transition">
          <UserPlus className="h-4 w-4" /> {t('Add talent profile')}
        </button>
      </PageHead>

      <div className="rounded-2xl border border-clay/20 bg-clay/5 px-5 py-4 text-sm text-muted-foreground">
        {t(overview.data?.hasConfiguredOwner
          ? 'Admins can add other admins and talent. The configured owner controls recruiter access. Role changes require confirmation and are recorded for owner review.'
          : 'Admins can add other admins and talent. With no configured owner, active admins can manage recruiter access; all changes are audited.')}
      </div>

      {overview.isLoading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="h-24 animate-pulse rounded-2xl border bg-card" />)}</div>}
      {overview.isError && <ErrorState message={errMsg(overview.error)} onRetry={() => void overview.refetch()} />}
      {overview.data && <>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('Platform totals')}>
          {[
            { label: 'Accounts', value: overview.data.accounts.length, icon: Users },
            { label: 'Talent profiles', value: overview.data.counts.talents, icon: UserPlus },
            { label: 'Openings', value: overview.data.counts.jobs, icon: BriefcaseBusiness },
            { label: 'Applications', value: overview.data.counts.applications, icon: Check },
          ].map(({ label, value, icon: Icon }) => <article key={label} className="rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between text-muted-foreground"><span className="font-mono text-[10px] uppercase tracking-[0.16em]">{t(label)}</span><Icon className="h-4 w-4" /></div>
            <p className="mt-3 font-display text-3xl">{value}</p>
          </article>)}
        </section>

        <AdminApprovals />

        <section className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="rounded-2xl border bg-card p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Invite a member')}</p>
            <h2 className="mt-2 font-display text-2xl">{t('Bring someone in')}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{t('They’ll receive a sign-up link and get the role you choose after verifying their email.')}</p>
            <form onSubmit={submitInvite} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t('Email address')}</span>
                <input type="email" autoComplete="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)}
                  data-testid="input-admin-invite-email" placeholder="name@example.com" className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-none focus:border-clay focus:ring-2 focus:ring-clay/20" />
              </label>
              <label className="block">
                <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t('Account type')}</span>
                <select data-testid="select-admin-invite-role" value={role} onChange={(event) => setRole(event.target.value as InviteRole)}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm">
                  <option value="admin">{t('Platform admin')}</option>
                  <option value="talent">{t('Talent')}</option>
                  {overview.data?.canManageRecruiters && <option value="recruiter">{t('Recruiter')}</option>}
                </select>
              </label>
              <button type="submit" data-testid="button-send-admin-invitation" disabled={createInvite.isPending} className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-sand disabled:opacity-60">
                <MailPlus className="h-4 w-4" /> {createInvite.isPending ? t('Sending…') : t('Send invitation')}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-end justify-between gap-4">
              <div><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('Waiting to join')}</p><h2 className="mt-2 font-display text-2xl">{t('Pending invitations')}</h2></div>
              <span className="font-mono text-xs text-muted-foreground">{overview.data.invites.length} {t('pending')}</span>
            </div>
            {overview.data.invites.length === 0 ? <p className="mt-6 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">{t('No invitations are waiting for acceptance.')}</p> :
              <div className="mt-5 divide-y">
                {overview.data.invites.map((invite) => <div key={invite.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{invite.email}</p><p className="mt-1 text-xs text-muted-foreground">{t(roleLabel[invite.role])} · {t('Sent')} {new Date(invite.createdAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}</p></div>
                  <button type="button" aria-label={`${t('Cancel invitation to')} ${invite.email}`} disabled={deleteInvite.isPending}
                    onClick={() => setConfirmation({ kind: 'invite', id: invite.id, email: invite.email })}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">
                    <X className="h-3.5 w-3.5" /> {t('Cancel')}
                  </button>
                </div>)}
              </div>}
          </div>
        </section>

        <section className="rounded-2xl border bg-card">
          <div className="border-b p-6"><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t('People and access')}</p><h2 className="mt-2 font-display text-2xl">{t('Platform accounts')}</h2></div>
          {overview.data.accounts.length === 0 ? <p className="p-6 text-sm text-muted-foreground">{t('No accounts yet.')}</p> : <div className="divide-y">
            {overview.data.accounts.map((account) => <div key={account.userId} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{account.email || t('Email unavailable')}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(account.role === 'admin' && !account.hasAdminAccess ? 'Admin grant required' : roleLabel[account.role] ?? account.role)}
                  {account.isProtectedOwner && ` · ${t('Protected owner')}`}
                  {' · '}{t('Joined')} {new Date(account.createdAt).toLocaleDateString(language === 'ar' ? 'ar' : 'en')}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <span className={`rounded-full px-2.5 py-1 text-xs ${account.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-destructive/10 text-destructive'}`}>
                  {t(account.isActive ? 'Active' : 'Access disabled')}
                </span>
                {account.userId !== userId && account.isProtectedOwner && <span className="text-xs text-muted-foreground">{t('Protected owner')}</span>}
                {account.userId !== userId && !account.isProtectedOwner && account.role === 'recruiter' && !overview.data.canManageRecruiters &&
                  <span className="text-xs text-muted-foreground">{t('Recruiter access is owner-managed')}</span>}
                {account.userId !== userId && !account.isProtectedOwner && (overview.data.canManageRecruiters || account.role !== 'recruiter') && <>
                  <select data-testid={`select-account-role-${account.userId}`} aria-label={`${t('Account type for')} ${account.email}`}
                    value={roleDrafts[account.userId] ?? (account.role === 'admin' && !account.hasAdminAccess ? '' : account.role as MemberRole)}
                    onChange={(event) => setRoleDrafts((drafts) => ({ ...drafts, [account.userId]: event.target.value as MemberRole }))}
                    className="min-h-10 max-w-full rounded-full border bg-background px-3 py-1.5 text-xs">
                    {account.role === 'admin' && <option value="" disabled>{t(account.hasAdminAccess ? 'Choose access' : 'Admin grant required')}</option>}
                    <option value="admin">{t('Platform admin')}</option>
                    {overview.data.canManageRecruiters && <option value="recruiter">{t('Recruiter')}</option>}
                    <option value="talent">{t('Talent')}</option><option value="employer">{t('Employer')}</option>
                  </select>
                  {roleDrafts[account.userId] &&
                    roleDrafts[account.userId] !== (account.role === 'admin' && !account.hasAdminAccess ? '' : account.role) &&
                    <button type="button" disabled={updateAccount.isPending}
                      onClick={() => void saveRole(account.userId, account.email, account.isActive)}
                      className="min-h-10 whitespace-nowrap rounded-full bg-ink px-3 py-1.5 text-xs text-sand disabled:opacity-50">{t('Save role')}</button>}
                  {account.isActive ?
                    <button type="button" disabled={updateAccount.isPending} onClick={() => setConfirmation({ kind: 'account', userId: account.userId, email: account.email })}
                      className="min-h-10 whitespace-nowrap rounded-full border border-destructive/30 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/5 disabled:opacity-50">{t('Disable access')}</button> :
                    <button type="button" disabled={updateAccount.isPending} onClick={() => void restoreAccount(account.userId, account.email)}
                      className="min-h-10 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">{t('Restore access')}</button>}
                </>}
              </div>
            </div>)}
          </div>}
        </section>

        {overview.data.canManageRecruiters && <section className="rounded-2xl border bg-card">
          <div className="border-b p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">{t(overview.data.hasConfiguredOwner ? 'Owner audit trail' : 'Admin audit trail')}</p>
                <h2 className="mt-2 font-display text-2xl">{t('Role change history')}</h2>
              </div>
              {roleChanges.isSuccess && <button
                type="button"
                onClick={() => void exportRoleChanges()}
                disabled={isExportingRoleChanges}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {isExportingRoleChanges
                  ? t('Preparing download…')
                  : t(roleChangesStaffUserId ? 'Download filtered history CSV' : 'Download full history CSV')}
              </button>}
            </div>
            <label className="mt-5 block max-w-md">
              <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{t('Filter by staff member')}</span>
              <select
                data-testid="select-role-change-staff"
                value={roleChangesStaffUserId}
                onChange={(event) => {
                  setRoleChangesStaffUserId(event.target.value);
                  setRoleChangesPage(1);
                }}
                className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm"
              >
                <option value="">{t('All staff members')}</option>
                {overview.data.accounts
                  .filter((account) => account.role === 'admin' || account.role === 'recruiter' || account.userId === userId)
                  .map((account) => (
                    <option key={account.userId} value={account.userId}>
                      {account.email || t('Email unavailable')}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          {roleChanges.isLoading
            ? <p className="p-6 text-sm text-muted-foreground">{t('Loading role changes…')}</p>
            : roleChanges.isError
              ? <ErrorState message={errMsg(roleChanges.error)} onRetry={() => void roleChanges.refetch()} />
              : roleChanges.data?.roleChanges.length === 0
            ? <p className="p-6 text-sm text-muted-foreground">{t('No account role changes have been recorded.')}</p>
            : roleChanges.data && <>
              <div className="divide-y">
              {roleChanges.data.roleChanges.map((change, index) => {
                const target = overview.data.accounts.find((account) => account.userId === change.targetUserId);
                const actor = overview.data.accounts.find((account) => account.userId === change.actorUserId);
                return <div key={`${change.changedAt}-${change.targetUserId}-${index}`} className="flex flex-col gap-1 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm">
                    <span className="font-medium">{target?.email || t('Account no longer listed')}</span>
                    <span className="text-muted-foreground"> · {t(roleLabel[change.fromRole])} → {t(roleLabel[change.toRole])}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t('By')} {actor?.email || t('trusted operator')} · {new Date(change.changedAt).toLocaleString(language === 'ar' ? 'ar' : 'en')}
                  </p>
                </div>;
              })}
              </div>
              <div className="flex flex-col gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  {t('Showing')} {roleChanges.data.total === 0 ? 0 : (roleChanges.data.page - 1) * roleChanges.data.pageSize + 1}–{Math.min(roleChanges.data.page * roleChanges.data.pageSize, roleChanges.data.total)} {t('of')} {roleChanges.data.total}
                </p>
                {roleChanges.data.totalPages > 1 && <div className="flex items-center gap-2">
                  <button type="button" aria-label={t('Previous page')} disabled={roleChanges.data.page <= 1}
                    onClick={() => setRoleChangesPage((page) => Math.max(1, page - 1))}
                    className="inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                    <ChevronLeft className="h-4 w-4" /> {t('Previous')}
                  </button>
                  <span aria-live="polite" className="min-w-16 text-center text-xs text-muted-foreground">
                    {t('Page')} {roleChanges.data.page} {t('of')} {roleChanges.data.totalPages}
                  </span>
                  <button type="button" aria-label={t('Next page')} disabled={roleChanges.data.page >= roleChanges.data.totalPages}
                    onClick={() => setRoleChangesPage((page) => page + 1)}
                    className="inline-flex min-h-10 items-center gap-1 rounded-full border px-3 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50">
                    {t('Next')} <ChevronRight className="h-4 w-4" />
                  </button>
                </div>}
              </div>
            </>}
        </section>}
      </>}

      <TalentDialog open={profileOpen} onOpenChange={setProfileOpen} onSaved={() => void refresh()} />
      <ConfirmDelete
        open={!!confirmation}
        onOpenChange={(open) => { if (!open) setConfirmation(null); }}
        title={t(confirmation?.kind === 'invite' ? 'Cancel this invitation?' : confirmation?.kind === 'role' ? 'Confirm this account role change?' : 'Disable this account?')}
        description={confirmation?.kind === 'invite'
          ? <p>{t('The invitation link for')} <strong>{confirmation.email}</strong> {t('will stop working. You can send a new one later.')}</p>
          : confirmation?.kind === 'role'
            ? <p><strong>{confirmation.email}</strong> {t('will change from')} <strong>{t(roleLabel[confirmation.from])}</strong> {t('to')} <strong>{t(roleLabel[confirmation.to])}</strong>. {t('This change will be recorded in role audit history.')}</p>
            : <p><strong>{confirmation?.kind === 'account' ? confirmation.email : ''}</strong> {t('will lose access. Their records will stay in Jusoor.')}</p>}
        confirmLabel={t(confirmation?.kind === 'invite' ? 'Cancel invitation' : confirmation?.kind === 'role' ? 'Confirm role change' : 'Disable access')}
        onConfirm={confirmAction}
      />
    </div>
  );
}
