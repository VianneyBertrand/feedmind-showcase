import { cn } from '@/lib/utils';
import { getInitials } from '@/hooks/useSettings';

/** The signed-in person: their picture, or two letters of the name shown beside it. */
export function UserAvatar({
  user,
  className,
}: {
  user: { email: string; name?: string; image?: string } | null;
  className?: string;
}) {
  if (user?.image) {
    return (
      <img
        src={user.image}
        alt=""
        className={cn('size-9 shrink-0 rounded-full object-cover', className)}
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-title-sm text-foreground', className)}
    >
      {getInitials(user?.name || user?.email || '')}
    </span>
  );
}
