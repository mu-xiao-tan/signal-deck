import { useTranslation } from '@nocobase/i18n/client';
import type { ReactElement } from 'react';

import { PageContainer } from '#components/page-container';

export default function HomePage(): ReactElement {
  const { t } = useTranslation();
  return (
    <PageContainer>
      <h1 className='text-2xl font-semibold'>{t('app.title')}</h1>
      <p className='mt-2 text-muted-foreground'>
        {t('signalDeckHome.description')}
      </p>
    </PageContainer>
  );
}
