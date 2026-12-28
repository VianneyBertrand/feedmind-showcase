import Link from 'next/link';
import { cn } from '@/lib/utils';

/** The name, always the same size and always the way home. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'inline-flex h-11 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring',
        className,
      )}
    >
      <span className="font-sora text-title-xl lowercase text-foreground">feedmind</span>
    </Link>
  );
}
