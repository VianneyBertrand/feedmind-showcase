import { Skeleton } from '@/components/ui/skeleton';

/**
 * Placeholder shown while a summary is being fetched or streamed.
 *
 * Shaped like the thing it stands in for — one narrative paragraph, then three
 * takeaway blocks — so the page does not jump when the real content lands. The
 * public page used to hand-roll its own `animate-pulse` divs with a different
 * line pattern, which is how the same wait looked like two different products.
 */
export function SummarySkeleton() {
  return (
    <div className="space-y-lg" aria-busy="true">
      <div className="space-y-xs">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="space-y-xs">
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      ))}
    </div>
  );
}
