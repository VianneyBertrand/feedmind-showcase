import { cn } from '@/lib/utils';

// The colour is in the border and the wash: the words stay readable.
const TONES = {
  error: 'border-destructive bg-destructive/10',
  success: 'border-success bg-success/10',
  warning: 'border-warning bg-warning/10',
};

/** A message about what just happened, above the form it concerns. */
export function Notice({ tone, children }: { tone: 'error' | 'success' | 'warning'; children: React.ReactNode }) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-lg border px-md py-sm text-body-lg text-foreground',
        TONES[tone],
      )}
    >
      {children}
    </p>
  );
}
