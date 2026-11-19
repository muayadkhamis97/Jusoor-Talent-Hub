import { useAuth } from '@clerk/react';
import { useGetAccount, getGetAccountQueryKey, type AccountRole } from '@workspace/api-client-react';

export type Role = NonNullable<AccountRole>;

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Platform admin',
  candidate: 'Candidate',
  employer: 'Employer',
  recruiter: 'Jusoor recruiter',
};

/** Single source of truth for auth + enrolled role. Private queries must gate on `role`. */
export function useAccount() {
  const { isLoaded, isSignedIn } = useAuth();
  const signedIn = !!isLoaded && !!isSignedIn;
  const q = useGetAccount({ query: { queryKey: getGetAccountQueryKey(), enabled: signedIn, staleTime: 60_000 } });
  const role: Role | null = signedIn ? (q.data?.role ?? null) : null;
  return {
    authLoaded: !!isLoaded,
    signedIn,
    userId: signedIn ? q.data?.userId ?? null : null,
    loading: !isLoaded || (signedIn && q.isLoading),
    error: signedIn ? q.error : null,
    refetch: q.refetch,
    role,
    enrolled: !!role,
    can: {
      createTalent: role === 'candidate' || role === 'recruiter' || role === 'admin',
      createJob: role === 'employer' || role === 'recruiter' || role === 'admin',
      apply: role === 'candidate' || role === 'recruiter' || role === 'admin',
      reviewApplications: role === 'employer' || role === 'recruiter' || role === 'admin',
      seeAgencyStats: role === 'recruiter' || role === 'admin',
    },
  };
}
