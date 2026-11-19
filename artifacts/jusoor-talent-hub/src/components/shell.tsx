import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Menu, X } from 'lucide-react';
import { useAuth, useClerk } from '@clerk/react';
import { cn } from '@/lib/utils';
import { useAccount } from '@/lib/account-context';

const NAV = [
  { href: '/', label: 'Agency' },
  { href: '/talent', label: 'Talent' },
  { href: '/jobs', label: 'Openings' },
  { href: '/career-development-program', label: 'Program' },
  { href: '/workspace', label: 'Workspace' },
];

export function Logo() {
  return (
    <Link href="/" data-testid="link-home" aria-label="Jusoor Talent Hub" className="group flex items-center gap-3">
      <img src={`${import.meta.env.BASE_URL}brand/jusoor-mark-color.png`} alt="" aria-hidden="true"
        className="h-10 w-auto object-contain transition-transform duration-500 group-hover:-translate-y-0.5" />
      <span className="flex flex-col leading-none">
        <span className="font-sans text-base font-bold uppercase tracking-[0.13em] text-clay">Jusoor</span>
        <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground">Talent Hub</span>
      </span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { account } = useAccount();
  const nav = account?.role === 'admin' ? [...NAV, { href: '/admin', label: 'Admin' }] : NAV;
  const active = (h: string) => (h === '/' ? loc === '/' : loc.startsWith(h));
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 rounded-full border bg-card/70 p-1">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} data-testid={`link-nav-${n.label.toLowerCase()}`}
                className={cn('relative rounded-full px-4 py-1.5 text-sm transition-colors', active(n.href) ? 'bg-ink text-sand' : 'text-foreground/70 hover:text-foreground')}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden md:flex items-center gap-2">
            {isLoaded && isSignedIn ? <>
              <Link href="/workspace" className="rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground">Workspace</Link>
              <button onClick={() => signOut({ redirectUrl: baseHome() })} className="rounded-full border px-4 py-2 text-sm hover:bg-muted">Sign out</button>
            </> : isLoaded ? <>
              <Link href="/sign-in" className="rounded-full border px-4 py-2 text-sm hover:bg-muted">Sign in</Link>
              <Link href="/sign-up" className="rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">Join Jusoor</Link>
            </> : null}
          </div>
          <button data-testid="button-menu" className="md:hidden p-2" onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav className="md:hidden border-t bg-background px-5 py-3 flex flex-col">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)}
                className={cn('py-3 font-display text-2xl', active(n.href) ? 'text-clay' : '')}>{n.label}</Link>
            ))}
            {isLoaded && (isSignedIn ? <button className="py-3 text-left text-clay" onClick={() => signOut({ redirectUrl: baseHome() })}>Sign out</button> : <>
              <Link href="/sign-in" onClick={() => setOpen(false)} className="py-3">Sign in</Link>
              <Link href="/sign-up" onClick={() => setOpen(false)} className="py-3 text-clay">Create account</Link>
            </>)}
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t mt-24">
        <div className="mx-auto max-w-7xl px-5 py-10 flex flex-col md:flex-row gap-6 md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground max-w-md">Jusoor means "bridges". A talent partner built around people, not pipelines.</p>
          </div>
          <div className="flex gap-5 text-sm text-muted-foreground">
            {nav.map((n) => <Link key={n.href} href={n.href} className="hover:text-foreground">{n.label}</Link>)}
          </div>
        </div>
      </footer>
    </div>
  );
}

function baseHome() {
  return import.meta.env.BASE_URL || '/';
}
