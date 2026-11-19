import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import type { Account } from '@workspace/api-client-react';

export type AccountContextValue = {
  account: Account | null;
  loading: boolean;
  error: Error | null;
};

export const AccountContext = createContext<AccountContextValue>({
  account: null,
  loading: false,
  error: null,
});

export function useAccount() {
  return useContext(AccountContext);
}
