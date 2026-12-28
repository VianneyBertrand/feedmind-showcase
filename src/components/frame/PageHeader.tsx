/** The title of a page inside the app frame: same place, same size, every page. */
export function PageHeader({
  title,
  description,
  media,
  action,
}: {
  title: string;
  description?: string;
  /** A picture that belongs to the title, such as a creator's. */
  media?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="mb-xl flex flex-wrap items-center justify-between gap-md">
      <div className="flex min-w-0 items-center gap-md">
        {media}
        <div className="min-w-0">
          <h1 className="text-display-md text-foreground text-balance lg:text-display-lg">{title}</h1>
          {description && <p className="mt-xs max-w-[60ch] text-body-lg text-muted-foreground">{description}</p>}
        </div>
      </div>
      {action}
    </header>
  );
}
