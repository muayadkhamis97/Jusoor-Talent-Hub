import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ClerkProvider, Show, useAuth, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { shadcn } from '@clerk/themes';
import { arSA } from '@clerk/localizations';
import { Redirect, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Shell } from '@/components/shell';
import { Members } from '@/components/gate';
import NotFound from '@/pages/not-found';
import Home from '@/pages/home';
import TalentPage from '@/pages/talent';
import TalentDetail from '@/pages/talent-detail';
import JobsPage from '@/pages/jobs';
import JobDetail from '@/pages/job-detail';
import Workspace from '@/pages/workspace';
import AdminPage from '@/pages/admin';
import CareerProgramPage from '@/pages/career-program';
import AboutPage from '@/pages/about';
import { useAccount } from '@/lib/account';
import { clearSignupIntent, SignInPage, SignUpPage } from '@/pages/auth';
import { LanguageProvider, useLanguage } from '@/lib/language';

const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || '/'
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: shadcn,
  cssLayerName: 'clerk',
  options: {
    logoPlacement: 'inside' as const,
    logoLinkUrl: basePath || '/',
    logoImageUrl: `${window.location.origin}${basePath}/brand/jusoor-mark-color.png`,
  },
  variables: {
    colorPrimary: '#C0212E',
    colorForeground: '#122B30',
    colorMutedForeground: '#4F6468',
    colorDanger: '#B32A35',
    colorBackground: '#FCF9F4',
    colorInput: '#FFFDF9',
    colorInputForeground: '#122B30',
    colorNeutral: '#122B30',
    fontFamily: "'Manrope', system-ui, sans-serif",
    borderRadius: '0.85rem',
  },
  elements: {
    rootBox: 'w-full flex justify-center',
    cardBox: 'bg-[#FCF9F4] rounded-[1.75rem] w-[440px] max-w-full overflow-hidden border border-[hsl(32_25%_84%)] shadow-[0_24px_60px_-20px_hsl(20_40%_20%/0.25)]',
    card: '!shadow-none !border-0 !bg-transparent !rounded-none',
    footer: '!shadow-none !border-0 !bg-transparent !rounded-none',
    headerTitle: "text-[#122B30] text-3xl font-light tracking-tight [font-family:'Manrope',system-ui,sans-serif]",
    headerSubtitle: 'text-[#4F6468]',
    socialButtonsBlockButtonText: 'text-[#122B30] font-medium',
    formFieldLabel: 'text-[#122B30] font-medium',
    footerActionLink: 'text-[#CE4E27] font-semibold',
    footerActionText: 'text-[#4F6468]',
    dividerText: 'text-[#4F6468]',
    identityPreviewEditButton: 'text-[#CE4E27]',
    formFieldSuccessText: 'text-[hsl(160_45%_28%)]',
    alertText: 'text-[#122B30]',
    logoBox: 'h-12 justify-center',
    logoImage: 'h-12 w-12',
    socialButtonsBlockButton: 'border border-[hsl(32_22%_78%)] bg-[#FFFDF9] rounded-full transition',
    formButtonPrimary: 'bg-[#CE4E27] text-[#FBF6EE] rounded-full py-2.5 font-medium transition shadow-none',
    formFieldInput: 'bg-[#FFFDF9] text-[#122B30] border border-[hsl(32_22%_78%)] rounded-xl',
    footerAction: 'justify-center',
    dividerLine: 'bg-[hsl(32_25%_84%)]',
    alert: 'bg-[hsl(40_85%_92%)] border border-[hsl(40_60%_75%)] rounded-xl',
    otpCodeFieldInput: 'border border-[hsl(32_22%_78%)] text-[#122B30]',
    formFieldRow: 'gap-3',
    main: 'gap-5',
  },
};

function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const qc = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== userId) {
        qc.cancelQueries();
        qc.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, qc]);

  return null;
}

function AccountQueryScope({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  // Separate caches AND component state per identity, before rendering any private UI.
  const client = useMemo(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } } }), [userId]);
  useEffect(() => () => {
    void client.cancelQueries();
    client.clear();
  }, [client]);
  return (
    <QueryClientProvider key={userId ?? 'anonymous'} client={client}>
      <ClerkQueryClientCacheInvalidator />
      {children}
    </QueryClientProvider>
  );
}

function HomeRedirect() {
  return (
    <>
      <Show when="signed-in"><Redirect to="/workspace" /></Show>
      <Show when="signed-out"><Home /></Show>
    </>
  );
}

function AgencyRoute() {
  return (
    <>
      <Show when="signed-in"><Redirect to="/workspace" /></Show>
      <Show when="signed-out"><Redirect to="/sign-up?role=employer" /></Show>
    </>
  );
}

function WorkspaceRoute() {
  return (
    <>
      <Show when="signed-in"><Members what="your workspace"><Workspace /></Members></Show>
      <Show when="signed-out"><Redirect to="/" /></Show>
    </>
  );
}

function CandidateEnrollmentRoute() {
  useEffect(() => clearSignupIntent(), []);
  return <Members defaultRole="candidate"><Redirect to="/workspace" /></Members>;
}

function EmployerEnrollmentRoute() {
  useEffect(() => clearSignupIntent(), []);
  return <Members defaultRole="employer"><Redirect to="/workspace" /></Members>;
}

const TalentRoute = () => <Members what="talent profiles" defaultRole="candidate"><TalentPage /></Members>;
const TalentDetailRoute = () => <Members what="this profile" defaultRole="candidate"><TalentDetail /></Members>;
function AdminRoute() {
  const { role } = useAccount();
  return <Members what="platform administration">{role === 'admin' ? <AdminPage /> : <Redirect to="/workspace" />}</Members>;
}

function Router() {
  const [loc] = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc]);
  return (
    <Switch>
      <Route path="/sign-in/*?" component={SignInPage} />
      <Route path="/sign-up/*?" component={SignUpPage} />
      <Route>
        <Shell>
          <RoutedErrorBoundary>
            <Switch>
              <Route path="/" component={HomeRedirect} />
              <Route path="/agency" component={AgencyRoute} />
              <Route path="/workspace" component={WorkspaceRoute} />
              <Route path="/candidate-enrollment" component={CandidateEnrollmentRoute} />
              <Route path="/employer-enrollment" component={EmployerEnrollmentRoute} />
              <Route path="/admin" component={AdminRoute} />
              <Route path="/about" component={AboutPage} />
              <Route path="/career-development-program" component={CareerProgramPage} />
              <Route path="/welcome"><Redirect to="/workspace" /></Route>
              <Route path="/talent" component={TalentRoute} />
              <Route path="/talent/:id" component={TalentDetailRoute} />
              <Route path="/jobs" component={JobsPage} />
              <Route path="/jobs/:id" component={JobDetail} />
              <Route component={NotFound} />
            </Switch>
          </RoutedErrorBoundary>
        </Shell>
      </Route>
    </Switch>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();
  const { language } = useLanguage();
  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={language === 'ar' ? arSA : {
        signIn: { start: { title: 'Welcome back to Jusoor', subtitle: 'Sign in to your private workspace' } },
        signUp: { start: { title: 'Join Jusoor', subtitle: 'Your profile stays private to the people you choose' } },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <AccountQueryScope>
        <TooltipProvider>
          <Router />
          <Toaster />
        </TooltipProvider>
      </AccountQueryScope>
    </ClerkProvider>
  );
}

function App() {
  return (
    <LanguageProvider>
      <WouterRouter base={basePath}>
        <ClerkProviderWithRoutes />
      </WouterRouter>
    </LanguageProvider>
  );
}

export default App;
