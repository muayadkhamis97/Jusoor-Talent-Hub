import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BriefcaseBusiness, Check, MailPlus, UserPlus, Users, X } from 'lucide-react';
import {
  getGetAdminOverviewQueryKey,
  useCreateAdminInvite,
  useDeleteAdminInvite,
  useGetAdminOverview,
  useUpdateAdminAccount,
} from '@workspace/api-client-react';
import { ConfirmDelete, ErrorState, PageHead } from '@/components/bits';
import { TalentDialog } from '@/components/forms';
import { errMsg } from '@/lib/jusoor';
import { useToast } from '@/hooks/use-toast';

type Confirmation =
  | { kind: 'invite'; id: number; email: string }
  | { kind: 'account'; userId: string; email: string };
type MemberRole = 'recruiter' | 'talent' | 'employer';

const roleLabel: Record<string, string> = {
  admin: 'Platform admin',
  recruiter: 'Recruiter',
  talent: 'Talent',
  employer: 'Employer',
};

export default function AdminPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const overview = useGetAdminOverview({ query: { queryKey: getGetAdminOverviewQueryKey(), refetchInterval: 30_000 } });
  const createInvite = useCreateAdminInvite();
  const deleteInvite = useDeleteAdminInvite();
  const updateAccount = useUpdateAdminAccount();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'recruiter' | 'talent'>('recruiter');
  const [profileOpen, setProfileOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, MemberRole>>({});

  const refresh = async () => queryClient.invalidateQueries({ queryKey: getGetAdminOverviewQueryKey() });
  const submitInvite = async (event: FormEvent) => {
    event.preventDefault();
    try {
      await createInvite.mutateAsync({ data: { email: email.trim(), role } });
      setEmail('');
      toast({ title: 'Invitation sent', description: `A ${role} invitation was emailed.` });
      await refresh();
    } catch (error) {
      toast({ title: 'Could not send invitation', description: errMsg(error), variant: 'destructive' });
    }
  };

  const confirmAction = async () => {
    if (!confirmation) return;
    try {
      if (confirmation.kind === 'invite') {
        await deleteInvite.mutateAsync({ id: confirmation.id });
        toast({ title: 'Invitation cancelled', description: `${confirmation.email} can no longer use that invitation link.` });
      } else {
        await updateAccount.mutateAsync({ userId: confirmation.userId, data: { isActive: false } });
        toast({ title: 'Account access disabled', description: `${confirmation.email} can no longer use Jusoor.` });
      }
      await refresh();
    } catch (error) {
      toast({ title: 'Could not update access', description: errMsg(error), variant: 'destructive' });
      throw error;
    }
  };

  const restoreAccount = async (userId: string, accountEmail: string) => {
    try {
      await updateAccount.mutateAsync({ userId, data: { isActive: true } });
      toast({ title: 'Account restored', description: `${accountEmail} can use Jusoor again.` });
      await refresh();
    } catch (error) {
      toast({ title: 'Could not restore account', description: errMsg(error), variant: 'destructive' });
    }
  };

  const saveRole = async (userId: string, accountEmail: string, isActive: boolean) => {
    const role = roleDrafts[userId];
    if (!role) return;
    try {
      await updateAccount.mutateAsync({ userId, data: { isActive, role } });
      setRoleDrafts((drafts) => { const next = { ...drafts }; delete next[userId]; return next; });
      toast({ title: 'Account type updated', description: `${accountEmail} now has ${roleLabel[role].toLowerCase()} access.` });
      await refresh();
    } catch (error) {
      toast({ title: 'Could not change account type', description: errMsg(error), variant: 'destructive' });
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-5 py-12 md:py-16 space-y-10">
      <PageHead eyebrow="Platform administration" title={<>A clear view of <em className="text-clay">Jusoor.</em></>}>
        <button onClick={() => setProfileOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-clay px-5 py-2.5 text-sm font-medium text-primary-foreground hover:-translate-y-0.5 transition">
          <UserPlus className="h-4 w-4" /> Add talent profile
        </button>
      </PageHead>

      <div className="rounded-2xl border border-clay/20 bg-clay/5 px-5 py-4 text-sm text-muted-foreground">
        Recruiters can add talent and openings, and manage only the records they create. Invite new members or change a non-admin account’s type here.
      </div>

      {overview.isLoading && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((n) => <div key={n} className="h-24 animate-pulse rounded-2xl border bg-card" />)}</div>}
      {overview.isError && <ErrorState message={errMsg(overview.error)} onRetry={() => void overview.refetch()} />}
      {overview.data && <>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Platform totals">
          {[
            { label: 'Accounts', value: overview.data.accounts.length, icon: Users },
            { label: 'Talent profiles', value: overview.data.counts.talents, icon: UserPlus },
            { label: 'Openings', value: overview.data.counts.jobs, icon: BriefcaseBusiness },
            { label: 'Applications', value: overview.data.counts.applications, icon: Check },
          ].map(({ label, value, icon: Icon }) => <article key={label} className="rounded-2xl border bg-card p-5">
            <div className="flex items-center justify-between text-muted-foreground"><span className="font-mono text-[10px] uppercase tracking-[0.16em]">{label}</span><Icon className="h-4 w-4" /></div>
            <p className="mt-3 font-display text-3xl">{value}</p>
          </article>)}
        </section>

        <section className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="rounded-2xl border bg-card p-6">
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Invite a member</p>
            <h2 className="mt-2 font-display text-2xl">Bring someone in</h2>
            <p className="mt-2 text-sm text-muted-foreground">They’ll receive a sign-up link and get the role you choose after verifying their email.</p>
            <form onSubmit={submitInvite} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Email address</span>
                <input type="email" autoComplete="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@example.com" className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm outline-none focus:border-clay focus:ring-2 focus:ring-clay/20" />
              </label>
              <label className="block">
                <span className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Account type</span>
                <select value={role} onChange={(event) => setRole(event.target.value as 'recruiter' | 'talent')}
                  className="w-full rounded-xl border bg-background px-3.5 py-2.5 text-sm">
                  <option value="recruiter">Recruiter</option>
                  <option value="talent">Talent</option>
                </select>
              </label>
              <button type="submit" disabled={createInvite.isPending} className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-sand disabled:opacity-60">
                <MailPlus className="h-4 w-4" /> {createInvite.isPending ? 'Sending…' : 'Send invitation'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border bg-card p-6">
            <div className="flex items-end justify-between gap-4">
              <div><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">Waiting to join</p><h2 className="mt-2 font-display text-2xl">Pending invitations</h2></div>
              <span className="font-mono text-xs text-muted-foreground">{overview.data.invites.length} pending</span>
            </div>
            {overview.data.invites.length === 0 ? <p className="mt-6 rounded-xl border border-dashed p-5 text-sm text-muted-foreground">No invitations are waiting for acceptance.</p> :
              <div className="mt-5 divide-y">
                {overview.data.invites.map((invite) => <div key={invite.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0"><p className="truncate text-sm font-medium">{invite.email}</p><p className="mt-1 text-xs text-muted-foreground">{roleLabel[invite.role]} · Sent {new Date(invite.createdAt).toLocaleDateString()}</p></div>
                  <button type="button" aria-label={`Cancel invitation to ${invite.email}`} disabled={deleteInvite.isPending}
                    onClick={() => setConfirmation({ kind: 'invite', id: invite.id, email: invite.email })}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">
                    <X className="h-3.5 w-3.5" /> Cancel
                  </button>
                </div>)}
              </div>}
          </div>
        </section>

        <section className="rounded-2xl border bg-card">
          <div className="border-b p-6"><p className="font-mono text-[11px] uppercase tracking-[0.18em] text-clay">People and access</p><h2 className="mt-2 font-display text-2xl">Platform accounts</h2></div>
          {overview.data.accounts.length === 0 ? <p className="p-6 text-sm text-muted-foreground">No accounts yet.</p> : <div className="divide-y">
            {overview.data.accounts.map((account) => <div key={account.userId} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{account.email || 'Email unavailable'}</p>
                <p className="mt-1 text-xs text-muted-foreground">{roleLabel[account.role] ?? account.role} · Joined {new Date(account.createdAt).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded-full px-2.5 py-1 text-xs ${account.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-destructive/10 text-destructive'}`}>
                  {account.isActive ? 'Active' : 'Access disabled'}
                </span>
                {account.role !== 'admin' && <>
                  <select aria-label={`Account type for ${account.email}`} value={roleDrafts[account.userId] ?? account.role as MemberRole}
                    onChange={(event) => setRoleDrafts((drafts) => ({ ...drafts, [account.userId]: event.target.value as MemberRole }))}
                    className="rounded-full border bg-background px-3 py-1.5 text-xs">
                    <option value="recruiter">Recruiter</option><option value="talent">Talent</option><option value="employer">Employer</option>
                  </select>
                  {roleDrafts[account.userId] && roleDrafts[account.userId] !== account.role && <button type="button" disabled={updateAccount.isPending}
                    onClick={() => void saveRole(account.userId, account.email, account.isActive)}
                    className="rounded-full bg-ink px-3 py-1.5 text-xs text-sand disabled:opacity-50">Save role</button>}
                  {account.isActive ?
                    <button type="button" disabled={updateAccount.isPending} onClick={() => setConfirmation({ kind: 'account', userId: account.userId, email: account.email })}
                      className="rounded-full border border-destructive/30 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/5 disabled:opacity-50">Disable access</button> :
                    <button type="button" disabled={updateAccount.isPending} onClick={() => void restoreAccount(account.userId, account.email)}
                      className="rounded-full border px-3 py-1.5 text-xs hover:bg-muted disabled:opacity-50">Restore access</button>}
                </>}
              </div>
            </div>)}
          </div>}
        </section>
      </>}

      <TalentDialog open={profileOpen} onOpenChange={setProfileOpen} onSaved={() => void refresh()} />
      <ConfirmDelete
        open={!!confirmation}
        onOpenChange={(open) => { if (!open) setConfirmation(null); }}
        title={confirmation?.kind === 'invite' ? 'Cancel this invitation?' : 'Disable this account?'}
        description={confirmation?.kind === 'invite'
          ? <p>The invitation link for <strong>{confirmation.email}</strong> will stop working. You can send a new one later.</p>
          : <p><strong>{confirmation?.kind === 'account' ? confirmation.email : ''}</strong> will lose access. Their records will stay in Jusoor.</p>}
        confirmLabel={confirmation?.kind === 'invite' ? 'Cancel invitation' : 'Disable access'}
        onConfirm={confirmAction}
      />
    </div>
  );
}
