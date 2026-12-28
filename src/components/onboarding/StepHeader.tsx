'use client';

import { useEffect, useRef } from 'react';
import { useTranslation } from '@/lib/i18n';

export function StepHeader({ step, title, description, takeFocus }: {
  step: 1 | 2;
  title: string;
  description: string;
  /** True after a change of step: the button that was pressed is gone, start again from the title. */
  takeFocus: boolean;
}) {
  const { t } = useTranslation();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (takeFocus) heading.current?.focus();
  }, [takeFocus]);

  return (
    <header className="mb-xl">
      <p className="text-body-lg text-muted-foreground">{t('onboarding.step', { step, total: 2 })}</p>
      <h1 ref={heading} tabIndex={-1} className="mt-xs text-display-lg text-foreground text-balance outline-none">
        {title}
      </h1>
      <p className="mt-sm text-body-lg text-muted-foreground">{description}</p>
    </header>
  );
}
