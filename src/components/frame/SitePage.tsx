import { SITE_TEXT } from '@/components/frame/site';

/** A page of text outside the app: legal pages, a dead link, an error. */
export function SitePage({ title, description, children }: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`${SITE_TEXT} py-xxl md:py-section`}>
      <h1 className="text-display-lg text-foreground text-balance">{title}</h1>
      {description && <p className="mt-sm text-body-lg text-muted-foreground">{description}</p>}
      {children && <div className="mt-xl">{children}</div>}
    </div>
  );
}
