'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';

/** Sends a visitor home. True once the page may show the account's content. */
export function useSignedInOnly(): boolean {
  const router = useRouter();
  const { isGuest, loading } = useAuth();

  useEffect(() => {
    if (!loading && isGuest) router.push('/');
  }, [loading, isGuest, router]);

  return !loading && !isGuest;
}
