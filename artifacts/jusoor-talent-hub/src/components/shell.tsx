import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { LogOut, Menu, X, LayoutDashboard } from 'lucide-react';
import { useClerk, useUser } from '@clerk/react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Monogram } from '@/components/bits';
import { cn } from '@/lib/utils';
import { useAccount, ROLE_LABEL } from '@/lib/account';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

export function Logo() {
  return (
    <Link href="/" data-testid="link-home" aria-label="Jusoor Talent Hub" className="group flex items-center">
      <img src={`${import.meta.env.BASE_URL}brand/jusoor-logo-color.png`} alt="Jusoor"
        className="h-14 w-auto object-contain transition-transform duration-500 group-hover:-translate-y-0.5 md:h-16" />
    </Link>
  );
}

function useNav() {
  const { signedIn, enrolled, role } = useAccount();
  if (!signedIn) return [{ href: '/', label: 'Agency' }, { href: '/jobs', label: 'Openings' }, { href: '/career-development-program', label: 'Program' }];
  return [
    { href: '/agency', label: 'Agency' },
    ...(enrolled ? [{ href: '/talent', label: role === 'employer' ? 'Applicants' : role === 'candidate' ? 'My profiles' : 'Talent' }] : []),
    { href: '/jobs', label: 'Openings' },
    { href: '/career-development-program', label: 'Program' },
    { href: '/workspace', label: 'Workspace' },
    ...(role === 'admin' ? [{ href: '/admin', label: 'Admin' }] : []),
  ];
}

function UserMenu() {
  const { user } = useUser();
  const { signOut } = useClerk();
  const { role } = useAccount();
  const [, nav] = useLocation();
  const [leaving, setLeaving] = useState(false);
  const name = user?.fullName || user?.primaryEmailAddress?.emailAddress || 'Your account';
  return (
    <DropdownMenu>
      <DropdownMenuTrigger data-testid="button-user-menu" className="flex items-center gap-2 rounded-full border bg-card/70 py-1 pl-1 pr-3 transition hover:border-clay/40 outline-none focus-visible:ring-2 focus-visible:ring-clay/30">
        <Monogram name={name} size="sm" className="h-7 w-7 text-[10px]" />
        <span className="hidden lg:block text-sm max-w-[140px] truncate">{user?.firstName || 'Account'}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-xl">
        <DropdownMenuLabel className="font-normal">
          <p className="truncate text-sm font-medium" data-testid="text-user-name">{name}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-clay mt-0.5" data-testid="text-user-role">{role ? ROLE_LABEL[role] : 'Not set up yet'}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem data-testid="menu-workspace" onSelect={() => nav('/workspace')}><LayoutDashboard className="mr-2 h-4 w-4" /> Workspace</DropdownMenuItem>
        <DropdownMenuItem data-testid="button-sign-out" disabled={leaving}
          onSelect={() => { setLeaving(true); void signOut({ redirectUrl: basePath || '/' }); }}>
          <LogOut className="mr-2 h-4 w-4" /> {leaving ? 'Signing out…' : 'Sign out'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const { signedIn, authLoaded, can } = useAccount();
  const { signOut } = useClerk();
  const NAV = useNav();
  const active = (h: string) => (h === '/' ? loc === '/' : loc.startsWith(h));
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="bg-ink text-sand/90 text-[11px] font-mono tracking-wide text-center px-4 py-1.5">
        Profiles and applications stay private to the people involved. Open roles are public.
      </div>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-5 md:h-24">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 rounded-full border bg-card/70 p-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} data-testid={`link-nav-${n.label.toLowerCase().replace(/\s+/g, '-')}`}
                className={cn('relative rounded-full px-4 py-1.5 text-sm transition-colors', active(n.href) ? 'bg-ink text-sand' : 'text-foreground/70 hover:text-foreground')}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden md:flex items-center gap-2 min-w-[180px] justify-end">
            {!authLoaded ? <span className="h-9 w-32 rounded-full bg-muted animate-pulse" /> : signedIn ? (
              <>
                {can.createJob && <Link href="/workspace" data-testid="link-header-post" className="rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">Post an opening</Link>}
                <UserMenu />
              </>
            ) : (
              <>
                <Link href="/sign-in" data-testid="link-sign-in" className="rounded-full px-4 py-2 text-sm text-foreground/75 hover:text-foreground transition">Sign in</Link>
                <Link href="/sign-up" data-testid="link-sign-up" className="rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">Join Jusoor</Link>
              </>
            )}
          </div>
          <button data-testid="button-menu" className="md:hidden p-2" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav className="md:hidden border-t bg-background px-5 py-3 flex flex-col">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                className={cn('py-3 font-display text-2xl', active(n.href) ? 'text-clay' : '')}>{n.label}</Link>
            ))}
            <div className="mt-3 flex gap-2 border-t pt-4">
              {signedIn ? (
                <button data-testid="button-sign-out-mobile" onClick={() => signOut({ redirectUrl: basePath || '/' })} className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm"><LogOut className="h-4 w-4" /> Sign out</button>
              ) : (
                <>
                  <Link href="/sign-in" onClick={() => setOpen(false)} className="rounded-full border px-4 py-2 text-sm">Sign in</Link>
                  <Link href="/sign-up" onClick={() => setOpen(false)} className="rounded-full bg-clay px-4 py-2 text-sm text-primary-foreground">Join Jusoor</Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t mt-24">
        <div className="mx-auto max-w-7xl px-5 py-10 flex flex-col md:flex-row gap-6 md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground max-w-md">Jusoor means "bridges". A talent partner built around people, not pipelines. Your profile is only ever shown to the people you choose to cross toward.</p>
          </div>
          <div className="flex gap-5 text-sm text-muted-foreground">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-foreground">{n.label}</Link>)}
          </div>
        </div>
      </footer>
    </div>
  );
}
