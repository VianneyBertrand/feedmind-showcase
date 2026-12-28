'use client';

import { useRef } from 'react';

interface Handlers {
  onOpenAutoFocus?: (e: Event) => void;
  onCloseAutoFocus?: (e: Event) => void;
}

/**
 * Radix gives focus back to its own trigger only. Ours are opened from state:
 * without this, closing one sent a keyboard back to the top of the page.
 */
export function useReturnFocus({ onOpenAutoFocus, onCloseAutoFocus }: Handlers) {
  const opener = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: (e: Event) => {
      opener.current = document.activeElement as HTMLElement | null;
      onOpenAutoFocus?.(e);
    },
    onCloseAutoFocus: (e: Event) => {
      onCloseAutoFocus?.(e);
      // Safari does not focus a clicked button: then Radix knows the trigger better.
      if (e.defaultPrevented || !opener.current?.isConnected || opener.current === document.body) return;
      e.preventDefault();
      opener.current.focus({ preventScroll: true });
    },
  };
}
