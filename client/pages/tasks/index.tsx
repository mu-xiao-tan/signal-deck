import {
  copyText,
  resolveAppUrl,
  resolveListState,
} from '@nocobase/app-client';
import { useTranslation } from '@nocobase/i18n/client';
import { Cable, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Link, Outlet } from 'react-router';
import { ListFeedback, ListFeedbackActions } from '#components/list-feedback';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { TaskList } from './task-list.js';

export default function TaskActivityPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageContainer>
        <PageHeader
          title={t('taskReporting.pageTitle')}
          description={t('taskReporting.description')}
        />
        <TaskList />
        <details className='rounded-lg border bg-card p-4'>
          <summary className='cursor-pointer font-medium'>
            {t('taskReporting.connect')}
          </summary>
          <ConnectionGuide />
        </details>
      </PageContainer>
      <Outlet />
    </>
  );
}

function ConnectionGuide() {
  const { t } = useTranslation();
  const guide = useListData<{ data: { path: string; rules: string } }>(
    'taskReporting/connection',
  );
  const reply = guide.data?.data;
  const state = resolveListState(
    { data: guide.data, error: guide.error, isPending: guide.loading },
    reply ? 1 : 0,
  );
  return (
    <div className='mt-4 space-y-4'>
      <p className='text-sm text-muted-foreground'>
        {t('taskReporting.connectDescription')}
      </p>
      <Button
        variant='outline'
        nativeButton={false}
        render={<Link to='/me/api-keys' />}
      >
        <KeyRound aria-hidden='true' />
        {t('taskReporting.keys')}
      </Button>
      <ListFeedback state={state}>
        {reply && (
          <>
            <CopyBlock
              icon={<Cable aria-hidden='true' className='size-4' />}
              label={t('taskReporting.endpoint')}
              value={
                new URL(resolveAppUrl(reply.path), window.location.origin).href
              }
            />
            <p className='mt-4 text-sm text-muted-foreground'>
              {t('taskReporting.rulesDescription')}
            </p>
            <CopyBlock
              label={t('taskReporting.agentRules')}
              value={reply.rules}
            />
          </>
        )}
      </ListFeedback>
      <ListFeedbackActions
        state={state}
        onRetry={guide.reload}
        busy={guide.loading}
      />
    </div>
  );
}

function CopyBlock({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState<boolean>();
  return (
    <section className='min-w-0 space-y-2'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <h2 className='flex items-center gap-2 text-sm font-medium'>
          {icon}
          {label}
        </h2>
        <Button
          size='sm'
          variant='outline'
          aria-label={`${t('taskReporting.copy')} · ${label}`}
          onClick={() => {
            void copyText(value).then(setCopied);
          }}
        >
          <Copy aria-hidden='true' />
          {t('taskReporting.copy')}
        </Button>
      </div>
      <pre
        className='max-h-64 overflow-auto rounded-md border bg-muted p-3 text-sm wrap-anywhere whitespace-pre-wrap'
        tabIndex={0}
      >
        {value}
      </pre>
      {copied !== undefined && (
        <p role='status' className='text-sm text-muted-foreground'>
          {t(copied ? 'taskReporting.copied' : 'taskReporting.copyFailed')}
        </p>
      )}
    </section>
  );
}
