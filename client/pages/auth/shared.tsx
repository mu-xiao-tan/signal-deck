import { resolveAssetUrl } from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement, ReactNode } from 'react';

import { AuthSplitLayout } from '#extensions/nocobase-auth-split-layout/auth-split-layout';

import './auth-page.css';

export interface AuthPageProps {
  readonly className?: string;
  readonly title: ReactNode;
  readonly description: ReactNode;
  readonly children: ReactNode;
}

/** 登录和账户恢复共用表单外壳；宽屏右侧介绍信号台。 */
export function AuthPage({
  children,
  className,
  description,
  title,
}: AuthPageProps): ReactElement {
  const { t } = useTranslation();
  return (
    <AuthSplitLayout
      aside={<BrandPanel />}
      asideLabel={t('auth.about')}
      className={['auth-page', className].filter(Boolean).join(' ')}
      description={description}
      logo={<img alt='' src={resolveAssetUrl('/assets/favicon.svg')} />}
      name={t('app.title')}
      title={title}
    >
      {children}
    </AuthSplitLayout>
  );
}

// The brand panel stays dark in both color modes; its dedicated palette belongs to the theme presets.
function BrandPanel(): ReactElement {
  const { t } = useTranslation();
  return (
    <div className='auth-brand-panel relative grid h-full place-items-center overflow-hidden p-12 text-white'>
      <div className='relative w-full max-w-md'>
        <p className='text-xs font-semibold tracking-[0.16em] text-(--auth-brand-highlight) uppercase'>
          {t('app.title')}
        </p>
        <h2 className='mt-6 text-3xl leading-tight font-semibold tracking-tight'>
          {t('auth.brandTitle')}
        </h2>
        <p className='mt-6 text-sm leading-7 text-(--auth-brand-muted)'>
          {t('auth.brandDescription')}
        </p>
      </div>
    </div>
  );
}
