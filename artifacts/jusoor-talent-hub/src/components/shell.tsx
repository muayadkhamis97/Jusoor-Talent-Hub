import { type ReactNode, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'Agency' },
  { href: '/talent', label: 'Talent' },
  { href: '/jobs', label: 'Openings' },
  { href: '/workspace', label: 'Workspace' },
];

export function Logo() {
  return (
    <Link href="/" data-testid="link-home" className="group flex items-center gap-2.5">
      <svg viewBox="0 0 40 24" className="h-6 w-10 text-clay transition-transform duration-500 group-hover:-translate-y-0.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
        <path d="M3 21 Q20 -4 37 21" /><path d="M11 21 V12 M20 21 V8 M29 21 V12" strokeWidth="1.5" opacity=".6" />
        <path d="M1 21 H39" />
      </svg>
      <span className="font-display text-xl font-semibold tracking-tight">Jusoor<span className="text-clay">.</span></span>
    </Link>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const active = (h: string) => (h === '/' ? loc === '/' : loc.startsWith(h));
  return (
    <div className="min-h-[100dvh] flex flex-col">
      <div className="bg-ink text-sand/90 text-[11px] font-mono tracking-wide text-center px-4 py-1.5">
        SHARED DEMO — example records only. Do not enter private data.
      </div>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden md:flex items-center gap-1 rounded-full border bg-card/70 p-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} data-testid={`link-nav-${n.label.toLowerCase()}`}
                className={cn('relative rounded-full px-4 py-1.5 text-sm transition-colors', active(n.href) ? 'bg-ink text-sand' : 'text-foreground/70 hover:text-foreground')}>
                {n.label}
              </Link>
            ))}
          </nav>
          <Link href="/jobs" data-testid="link-header-post" className="hidden md:inline-flex rounded-full bg-clay px-4 py-2 text-sm font-medium text-primary-foreground transition hover:-translate-y-0.5 hover:shadow-md">
            Post an opening
          </Link>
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
          </nav>
        )}
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t mt-24">
        <div className="mx-auto max-w-7xl px-5 py-10 flex flex-col md:flex-row gap-6 md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-2 text-sm text-muted-foreground max-w-md">Jusoor means "bridges". A talent partner built around people, not pipelines. This is a shared demo release.</p>
          </div>
          <div className="flex gap-5 text-sm text-muted-foreground">
            {NAV.map((n) => <Link key={n.href} href={n.href} className="hover:text-foreground">{n.label}</Link>)}
          </div>
        </div>
      </footer>
    </div>
  );
}
