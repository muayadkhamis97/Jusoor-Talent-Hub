import { SignIn, SignUp } from '@clerk/react';
import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { LanguageSwitch, useLanguage } from '@/lib/language';

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '');
const CANDIDATE_SIGNUP_INTENT = 'jusoor:candidate-signup-intent';
const EMPLOYER_SIGNUP_INTENT = 'jusoor:employer-signup-intent';

type SignupIntent = 'candidate' | 'employer' | null;

function useSignupIntent(): SignupIntent {
  const requestedRole = new URLSearchParams(window.location.search).get('role');
  const [signupIntent] = useState<SignupIntent>(() => {
    if (requestedRole === 'candidate' || requestedRole === 'employer') return requestedRole;
    if (window.sessionStorage.getItem(CANDIDATE_SIGNUP_INTENT) === 'candidate') return 'candidate';
    if (window.sessionStorage.getItem(EMPLOYER_SIGNUP_INTENT) === 'employer') return 'employer';
    return null;
  });
  useEffect(() => {
    window.sessionStorage.removeItem(CANDIDATE_SIGNUP_INTENT);
    window.sessionStorage.removeItem(EMPLOYER_SIGNUP_INTENT);
    if (signupIntent === 'candidate') window.sessionStorage.setItem(CANDIDATE_SIGNUP_INTENT, 'candidate');
    if (signupIntent === 'employer') window.sessionStorage.setItem(EMPLOYER_SIGNUP_INTENT, 'employer');
  }, [signupIntent]);
  return signupIntent;
}

export function clearSignupIntent() {
  window.sessionStorage.removeItem(CANDIDATE_SIGNUP_INTENT);
  window.sessionStorage.removeItem(EMPLOYER_SIGNUP_INTENT);
}

function AuthFrame({ children, kicker, line }: { children: React.ReactNode; kicker: string; line: React.ReactNode }) {
  const { t } = useLanguage();
  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-[1fr_1.05fr] bg-background">
      <aside className="relative hidden lg:block overflow-hidden bg-ink">
        <img src={`${import.meta.env.BASE_URL}hero-bridge.jpg`} alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
        <div className="relative flex h-full flex-col justify-between p-12 text-sand">
          <Link href="/" data-testid="link-auth-home" className="inline-flex items-center gap-2 text-sm text-sand/80 hover:text-sand"><ArrowLeft className="h-4 w-4" /> Jusoor</Link>
          <div className="rise">
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-saffron">{t(kicker)}</p>
            <p className="mt-4 font-display text-5xl font-light leading-[1.05]">{line}</p>
            <p className="mt-5 max-w-sm text-sand/70">{t('Profiles and applications are only shown to the people involved. Nothing about you is listed publicly.')}</p>
          </div>
        </div>
      </aside>
      <main className="relative flex flex-col items-center justify-center px-4 py-12">
        <LanguageSwitch className="absolute end-4 top-4" />
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground lg:hidden"><ArrowLeft className="h-4 w-4" /> {t('Back to Jusoor')}</Link>
        <div className="rise w-full flex justify-center">{children}</div>
      </main>
    </div>
  );
}

export function SignInPage() {
  const { language } = useLanguage();
  const signupIntent = useSignupIntent();
  return (
    <AuthFrame kicker="Welcome back" line={language === 'ar' ? <>تابع من حيث <em className="text-saffron">توقفت.</em></> : <>Pick up where <em className="text-saffron">you left off.</em></>}>
      <SignIn
        routing="path"
        path={`${basePath}/sign-in`}
        signUpUrl={signupIntent ? `${basePath}/sign-up?role=${signupIntent}` : `${basePath}/sign-up`}
        forceRedirectUrl={signupIntent ? `${basePath}/${signupIntent}-enrollment` : undefined}
      />
    </AuthFrame>
  );
}

export function SignUpPage() {
  const { language } = useLanguage();
  const signupIntent = useSignupIntent();
  return (
    <AuthFrame kicker="Join Jusoor" line={language === 'ar' ? <>نسدّ <br /><em className="text-saffron">فجوة الفرص</em></> : <>Bridging the <br /><em className="text-saffron">Opportunity Gap</em></>}>
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={signupIntent ? `${basePath}/sign-in?role=${signupIntent}` : `${basePath}/sign-in`}
        forceRedirectUrl={signupIntent ? `${basePath}/${signupIntent}-enrollment` : undefined}
      />
    </AuthFrame>
  );
}
