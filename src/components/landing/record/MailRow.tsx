import { Star } from 'lucide-react';

/** One line of the drawn inbox, as filmed (see `RecordPanes`). */
export function MailRow({
  from,
  subject,
  preview,
  time,
  unread,
  onClick,
  ...rest
}: {
  from: string;
  subject: string;
  preview: string;
  time: string;
  unread?: boolean;
  onClick?: () => void;
} & React.HTMLAttributes<HTMLElement>) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      {...rest}
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex w-full items-center gap-md border-b border-zinc-100 px-md py-xs text-left transition-shadow duration-fast ${
        unread ? 'bg-white' : 'bg-zinc-50'
      } ${onClick ? 'cursor-pointer hover:shadow-[inset_0_0_0_1px_rgb(228_228_231),0_1px_3px_rgba(0,0,0,0.15)]' : ''}`}
    >
      <span className="size-4 shrink-0 rounded-sm border border-zinc-300" aria-hidden="true" />
      <Star className={`size-4 shrink-0 ${unread ? 'text-zinc-300' : 'text-zinc-200'}`} strokeWidth={1.5} />
      <span
        className={`w-37.5 shrink-0 truncate text-body-sm ${unread ? 'text-zinc-900' : 'text-zinc-600'}`}
      >
        {from}
      </span>
      <span className="min-w-0 flex-1 truncate text-body-sm">
        <span className={unread ? 'text-zinc-900' : 'text-zinc-600'}>{subject}</span>
        <span className="text-zinc-400"> — {preview}</span>
      </span>
      <span className={`shrink-0 text-caption ${unread ? 'text-zinc-700' : 'text-zinc-400'}`}>{time}</span>
    </Tag>
  );
}
