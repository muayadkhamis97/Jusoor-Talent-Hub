import React, { useEffect, useRef, type ReactNode } from 'react';
import { ClerkProvider, SignIn, SignUp, useAuth, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Redirect, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import type { Account, AccountInputRole } from '@workspace/api-client-react';
import { AccountContext, useAccount } from '@/lib/account-context';
export { useAccount } from '@/lib/account-context';
import { Shell } from '@/components/shell';
import Home from '@/pages/home';
import TalentPage from '@/pages/talent';
import TalentDetail from '@/pages/talent-detail';
import JobsPage from '@/pages/jobs';
import JobDetail from '@/pages/job-detail';
import CareerProgramPage from '@/pages/career-program';
import Workspace from '@/pages/workspace';
import AdminPage from '@/pages/admin';
import NotFound from '@/pages/not-found';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const clerkPubKey = publishableKeyFromHost(window.location.hostname, import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const brandLogoMarkUrl = `${window.location.origin}${basePath}/brand/jusoor-mark-color.png`;
const accountKey = ['jusoor-account'];

function landingForRole(role: Account['role']) {
  if (role === 'admin') return '/admin';
  if (role === 'employer') return '/jobs';
  if (role === 'recruiter') return '/workspace';
  return '/talent';
}

function stripBase(path: string) {
  return basePath && path.startsWith(basePath) ? path.slice(basePath.length) || '/' : path;
}

const appearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: brandLogoMarkUrl,
  },
  variables: {
    colorPrimary: '#C0212E',
    colorForeground: '#2C2E31',
    colorMutedForeground: '#6E7073',
    colorDanger: '#C0212E',
    colorBackground: '#FAFAFA',
    colorInput: '#FFFFFF',
    colorInputForeground: '#2C2E31',
    colorNeutral: '#6E7073',
    fontFamily: '"Bricolage Grotesque", sans-serif',
    borderRadius: '1rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#FAFAFA] rounded-3xl w-full max-w-full overflow-hidden border border-[#E0E1E2]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: 'text-[#2C2E31] font-semibold',
    headerSubtitle: 'text-[#6E7073]',
    socialButtonsBlockButtonText: 'text-[#2C2E31]',
    formFieldLabel: 'text-[#2C2E31]',
    footerActionLink: 'text-[#C0212E]',
    footerActionText: 'text-[#6E7073]',
    dividerText: 'text-[#6E7073]',
    identityPreviewEditButton: 'text-[#C0212E]',
    formFieldSuccessText: 'text-[#256b55]',
    alertText: 'text-[#8E1B25]',
    logoBox: 'h-10',
    logoImage: 'h-10',
    socialButtonsBlockButton: 'border-[#E0E1E2] bg-white',
    formButtonPrimary: 'bg-[#C0212E] hover:bg-[#A91C28]',
    formFieldInput: 'bg-white text-[#2C2E31] border-[#D9DADC]',
    footerAction: 'bg-transparent',
    dividerLine: 'bg-[#D9DADC]',
    alert: 'bg-[#FFF0F1] border-[#EDC4C8]',
    otpCodeFieldInput: 'bg-white text-[#2C2E31] border-[#D9DADC]',
    formFieldRow: 'text-[#2C2E31]',
    main: 'text-[#2C2E31]',
  },
};

function AccountProvider({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const query = useQuery({
    queryKey: accountKey,
    enabled: isLoaded && !!isSignedIn,
    retry: false,
    queryFn: async (): Promise<Account | null> => {
      const response = await fetch(`${basePath}/api/me`, { credentials: 'include' });
      if (response.status === 404) return null;
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not load your account.');
      return body as Account;
    },
  });
  return <AccountContext.Provider value={{ account: query.data ?? null, loading: !isLoaded || (!!isSignedIn && query.isLoading), error: query.error }}>
    {children}
  </AccountContext.Provider>;
}

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null | undefined>(undefined);
  useEffect(() => addListener(({ user }) => {
    const userId = user?.id ?? null;
    if (previousUserId.current !== undefined && previousUserId.current !== userId) queryClient.clear();
    previousUserId.current = userId;
  }), [addListener, queryClient]);
  return null;
}

function WelcomePage() {
  const { isLoaded, isSignedIn } = useAuth();
  const { account, loading } = useAccount();
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [role, setRole] = React.useState<AccountInputRole>('talent');

  useEffect(() => {
    if (account) navigate(landingForRole(account.role), { replace: true });
  }, [account, navigate]);

  if (!isLoaded || loading) return <AuthFrame><p className="text-muted-foreground">Loading your account…</p></AuthFrame>;
  if (!isSignedIn) return <Redirect to="/sign-up" />;
  if (account) return null;
  const save = async () => {
    setSaving(true); setError('');
    try {
      const response = await fetch(`${basePath}/api/me`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || 'Could not finish setting up your account.');
      await queryClient.invalidateQueries({ queryKey: accountKey });
      navigate(landingForRole(body.role ?? role));
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setSaving(false); }
  };
  return <AuthFrame>
    <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-clay">Welcome to Jusoor</p>
    <h1 className="mt-3 font-display text-4xl font-light">How will you use Jusoor?</h1>
    <p className="mt-2 text-sm text-muted-foreground">Choose the account that best describes you. Contact the Jusoor admin if your account type needs to change.</p>
    <div className="mt-7 grid gap-3">
      {([
        ['talent', 'I’m looking for opportunities', 'Create a profile, discover roles, and track your applications.'],
        ['employer', 'I’m hiring talent', 'Post openings and manage applications for your company.'],
      ] as const).map(([value, title, description]) => <button key={value} type="button" onClick={() => setRole(value)}
        className={`rounded-2xl border p-4 text-left transition ${role === value ? 'border-clay bg-accent/60 ring-2 ring-clay/20' : 'hover:border-clay/50'}`}>
        <span className="block font-medium">{title}</span><span className="mt-1 block text-sm text-muted-foreground">{description}</span>
      </button>)}
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
    <button type="button" disabled={saving} onClick={save} className="mt-6 w-full rounded-full bg-clay px-5 py-3 text-sm font-medium text-primary-foreground disabled:opacity-60">
      {saving ? 'Setting up…' : 'Continue'}
    </button>
  </AuthFrame>;
}

function AuthFrame({ children }: { children: ReactNode }) {
  return <div className="grid min-h-[100dvh] place-items-center bg-background px-5 py-12">
    <div className="w-full max-w-md rounded-3xl border bg-card p-7 shadow-sm sm:p-9">
      <Link href="/" aria-label="Jusoor Talent Hub" className="inline-flex items-center gap-3">
        <img src={`${basePath}/brand/jusoor-mark-color.png`} alt="" aria-hidden="true" className="h-12 w-auto object-contain" />
        <span className="flex flex-col leading-none">
          <span className="font-sans text-base font-bold uppercase tracking-[0.13em] text-clay">Jusoor</span>
          <span className="mt-1 font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground">Talent Hub</span>
        </span>
      </Link>
      <div className="mt-7">{children}</div>
      <Link href="/" className="mt-7 inline-block text-sm text-muted-foreground underline">Back to Jusoor</Link>
    </div>
  </div>;
}

function SignInPage() {
  return <AuthFrame><SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} /></AuthFrame>;
}
function SignUpPage() {
  return <AuthFrame><SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`}
    forceRedirectUrl={`${basePath}/welcome`} fallbackRedirectUrl={`${basePath}/welcome`} /></AuthFrame>;
}

function Protected({ children }: { children: ReactNode }) {
  const { isLoaded, isSignedIn } = useAuth();
  const { signOut } = useClerk();
  const { account, loading, error } = useAccount();
  if (!isLoaded || loading) return <AuthFrame><p className="text-muted-foreground">Loading your secure workspace…</p></AuthFrame>;
  if (!isSignedIn) return <Redirect to="/sign-in" />;
  if (error) return <AuthFrame>
    <p role="alert" className="text-destructive">{error.message}</p>
    <button type="button" onClick={() => signOut({ redirectUrl: basePath || '/' })}
      className="mt-5 rounded-full border px-4 py-2 text-sm hover:bg-muted">Sign out</button>
  </AuthFrame>;
  if (!account) return <Redirect to="/welcome" />;
  return <>{children}</>;
}

function PrivateTalentPage() { return <Protected><Shell><TalentPage /></Shell></Protected>; }
function PrivateTalentDetail() { return <Protected><Shell><TalentDetail /></Shell></Protected>; }
function PrivateWorkspace() { return <Protected><Shell><Workspace /></Shell></Protected>; }
function AdminOnly() {
  const { account } = useAccount();
  if (account?.role !== 'admin') return <Redirect to="/workspace" />;
  return <Shell><AdminPage /></Shell>;
}
function PrivateAdmin() { return <Protected><AdminOnly /></Protected>; }
function PublicHome() { return <Shell><Home /></Shell>; }
function PublicJobs() { return <Shell><JobsPage /></Shell>; }
function PublicJobDetail() { return <Shell><JobDetail /></Shell>; }
function PublicCareerProgram() { return <Shell><CareerProgramPage /></Shell>; }
function SignInRoute() { return <SignInPage />; }
function SignUpRoute() { return <SignUpPage />; }

function Routes() {
  return <AccountProvider><Switch>
    <Route path="/sign-in/*?" component={SignInRoute} />
    <Route path="/sign-up/*?" component={SignUpRoute} />
    <Route path="/welcome" component={WelcomePage} />
    <Route path="/talent" component={PrivateTalentPage} />
    <Route path="/talent/:id" component={PrivateTalentDetail} />
    <Route path="/jobs" component={PublicJobs} />
    <Route path="/jobs/:id" component={PublicJobDetail} />
    <Route path="/career-development-program" component={PublicCareerProgram} />
    <Route path="/workspace" component={PrivateWorkspace} />
    <Route path="/admin" component={PrivateAdmin} />
    <Route path="/" component={PublicHome} />
    <Route component={NotFound} />
  </Switch></AccountProvider>;
}

export function AuthenticatedApp({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  return <ClerkProvider
    publishableKey={clerkPubKey}
    proxyUrl={clerkProxyUrl}
    appearance={appearance}
    signInUrl={`${basePath}/sign-in`}
    signUpUrl={`${basePath}/sign-up`}
    localization={{
      signIn: { start: { title: 'Welcome back', subtitle: 'Sign in to your Jusoor account' } },
      signUp: { start: { title: 'Join Jusoor', subtitle: 'Create your account to get started' } },
    }}
    routerPush={(to) => setLocation(stripBase(to))}
    routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
  >
    {children}
  </ClerkProvider>;
}

export function AppAuthRouter() {
  return <WouterRouter base={basePath}>
    <AuthenticatedApp>
      <React.Suspense fallback={<AuthFrame><p>Loading…</p></AuthFrame>}>
        <QueryAuthRoutes />
      </React.Suspense>
    </AuthenticatedApp>
  </WouterRouter>;
}

function QueryAuthRoutes() {
  return <>
    <ClerkQueryClientCacheInvalidator />
    <Routes />
  </>;
}
