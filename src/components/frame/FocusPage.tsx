import { MAIN_ID } from '@/components/frame/SkipLink';
import { Wordmark } from '@/components/frame/Wordmark';

/**
 * A page with one thing to do: sign in, sign up, set up the account.
 *
 * No menu, because there is nowhere else to go yet. On a wide screen the other
 * half can show what the form leads to.
 */
export function FocusPage({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className={aside ? 'min-h-dvh bg-background lg:grid lg:grid-cols-2' : 'min-h-dvh bg-background'}>
      <div className="mx-auto flex min-h-dvh w-full max-w-124 flex-col px-md pt-sm pb-xl md:px-xl">
        <header className="self-start">
          <Wordmark />
        </header>
        <main id={MAIN_ID} className="flex flex-1 flex-col pt-xl md:justify-center md:pt-0 md:pb-section">{children}</main>
      </div>
      {aside && (
        <aside className="hidden border-l border-border bg-card lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-center lg:overflow-hidden lg:p-section">
          {aside}
        </aside>
      )}
    </div>
  );
}
