import { Skeleton } from '@/components/ui/skeleton';

export const CREATOR_ROW = 'flex min-h-20 items-center gap-md py-sm';

export function CreatorRowList({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <ul aria-label={label} className="divide-y divide-border border-y border-border">
      {children}
    </ul>
  );
}

/** The shape of the list while it is on its way. The words are said elsewhere. */
export function CreatorRowsSkeleton() {
  return (
    <div className="divide-y divide-border border-y border-border" aria-hidden="true">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className={CREATOR_ROW}>
          <Skeleton className="size-11 shrink-0 rounded-full" />
          <div className="flex-1 space-y-xs">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-28" />
          </div>
        </div>
      ))}
    </div>
  );
}
