import { useTranslation } from '@nocobase/i18n/client';
import { resolveAssetUrl } from '@nocobase/app-client';
import type { ReactElement } from 'react';
import { Link } from 'react-router';

export interface AppBrandProps {
  readonly compact?: boolean;
}

export function AppBrand(inputProps: AppBrandProps): ReactElement {
  const { t } = useTranslation();
  const { compact = false } = inputProps;

  return (
    <Link
      aria-label={t('navigation.brandHome')}
      className='flex min-w-0 items-center text-foreground'
      to='/'
    >
      <img
        src={resolveAssetUrl('/assets/favicon.svg')}
        alt=''
        className='size-8 shrink-0'
      />
      {!compact && (
        <span className='ml-2 truncate text-base font-semibold'>
          {t('app.title')}
        </span>
      )}
    </Link>
  );
}
