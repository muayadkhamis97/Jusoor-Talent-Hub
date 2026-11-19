import { SignIn, SignUp } from '@clerk/react';
import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function AuthFrame({ children, kicker, line }: { children: React.ReactNode; kicker: string; line: React.ReactNode }) {
  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[1fr_1.05fr] bg-background">
      <aside className="relative hidden lg:block overflow-hidden bg-ink">
        <img src={`${import.meta.env.BASE_URL}hero-bridge.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-12 text-sand">
          <Link href="/" data-testid="link-auth-home" className="inline-flex items-center gap-2 text-sm text-sand/80 hover:text-sand"><ArrowLeft className="h-4 w-4" /> Jusoor</Link>
          <div className="rise">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-saffron">{kicker}</p>
            <p className="mt-4 font-display text-5xl font-light leading-[1.05]">{line}</p>
            <p className="mt-5 max-w-sm text-sand/70">Profiles and applications are only shown to the people involved. Nothing about you is listed publicly.</p>
          </div>
        </div>
      </aside>
      <main className="flex flex-col items-center justify-center px-4 py-12">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground lg:hidden"><ArrowLeft className="h-4 w-4" /> Back to Jusoor</Link>
        <div className="rise w-full flex justify-center">{children}</div>
      </main>
    </div>
  );
}

export function SignInPage() {
  return (
    <AuthFrame kicker="Welcome back" line={<>Pick up where <em className="text-saffron">you left off.</em></>}>
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthFrame>
  );
}

export function SignUpPage() {
  return (
    <AuthFrame kicker="Join Jusoor" line={<>Every great hire is a <em className="text-saffron">bridge.</em></>}>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthFrame>
  );
}
