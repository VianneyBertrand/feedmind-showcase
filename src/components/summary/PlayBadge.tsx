import { Play } from 'lucide-react';

/** Says that a picture plays. Always visible: a phone has no hover to reveal it. */
export function PlayBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-1.5 left-1.5 flex size-6 items-center justify-center rounded-full bg-black/70 text-white"
    >
      <Play className="size-3.5 translate-x-px fill-current" />
    </span>
  );
}
