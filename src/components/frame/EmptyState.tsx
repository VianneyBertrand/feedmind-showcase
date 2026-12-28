/**
 * Nothing to show under a field or a filter: why, and the way on. A page that
 * is empty as a whole says it in its own `PageHeader` instead.
 */
export function EmptyState({
  title,
  description,
  action,
}: {
  title?: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mt-xl">
      {title && <h2 className="text-title-xl text-foreground">{title}</h2>}
      <p className="mt-xs max-w-[60ch] text-body-lg text-muted-foreground">{description}</p>
      {action && <div className="mt-lg">{action}</div>}
    </div>
  );
}
