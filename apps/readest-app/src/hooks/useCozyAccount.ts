import { useEffect, useState } from 'react';
import { watchCozyAccount, type CozyAccount } from '@/services/cozyAccount';

/** The signed-in Cozy account; undefined until the first answer. */
export function useCozyAccount() {
  const [account, setAccount] = useState<CozyAccount | null | undefined>(undefined);
  useEffect(() => watchCozyAccount(setAccount), []);
  return account;
}
