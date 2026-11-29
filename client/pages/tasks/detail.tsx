import {
  ApiClientError,
  resolveListState,
  usePageBreadcrumb,
} from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  useLocation,
  useParams,
  useResolvedPath,
  useSearchParams,
} from 'react-router';
import { ListFeedback, ListFeedbackActions } from '#components/list-feedback';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { RecordLink } from '#components/record-link';
import { RouteChildPage } from '#components/route-child-page';
import { StatusBadge } from '#components/status-badge';
import { Alert } from '#components/ui/alert';
import { Button } from '#components/ui/button';
import { useListData } from '#hooks/use-list-data';
import { TABLE_URL_KEYS } from '#hooks/use-table-url-state';
import type {
  ReportView,
  TaskView,
} from '../../../server/task-reporting-contract.js';
import { useAncestorSearch } from '../../routing/route-context.js';
import { formatDuration } from './format-duration.js';
import { TaskStatus, type PageResult } from './task-list.js';

export default function TaskDetailsPage() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { taskId = '' } = useParams();
  const { search } = useLocation();
  const list = useResolvedPath('..').pathname;
  const listSearch = useAncestorSearch(list, TABLE_URL_KEYS);
  const task = useListData<{ data: TaskView }>(
    `reportedTasks/${encodeURIComponent(taskId)}`,
  );
  const item = task.data?.data;
  const parent = useListData<{ data: TaskView }>(
    `reportedTasks/${encodeURIComponent(item?.parentTaskId ?? '')}`,
    { active: !!item?.parentTaskId },
  );
  const parentItem = parent.data?.data;
  const title = item?.title ?? t('taskReporting.detail');
  usePageBreadcrumb([
    {
      label: t('taskReporting.pageTitle'),
      to: { pathname: list, search: listSearch },
    },
    ...(parentItem
      ? [
          {
            label: parentItem.title,
            to: {
              pathname: `${list}/${parentItem.taskId}`,
              search: listSearch,
            },
          },
        ]
      : []),
    { label: title },
  ]);
  const state = resolveListState(
    { data: task.data, error: task.error, isPending: task.loading },
    item ? 1 : 0,
  );
  const missing =
    task.error instanceof ApiClientError &&
    [400, 404].includes(task.error.status);
  const dates = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'medium',
  });
  return (
    <RouteChildPage>
      <PageContainer>
        <PageHeader title={title} />
        {missing ? (
          <Alert>{t('taskReporting.notFound')}</Alert>
        ) : (
          <>
            <ListFeedback state={state}>
              {item && (
                <div className='space-y-5'>
                  <div className='rounded-lg border bg-card p-4'>
                    <TaskStatus outcome={item.outcome} />
                    <dl className='mt-3 grid gap-3 text-sm sm:grid-cols-2'>
                      <DetailField
                        label={t('taskReporting.startedAt')}
                        value={dates.format(new Date(item.startedAt))}
                      />
                      <DetailField
                        label={t('taskReporting.finishedAt')}
                        value={
                          item.finishedAt
                            ? dates.format(new Date(item.finishedAt))
                            : '—'
                        }
                      />
                      <DetailField
                        label={t('taskReporting.duration')}
                        value={formatDuration(item.durationMs, locale)}
                      />
                      <DetailField
                        label={t('taskReporting.taskId')}
                        value={item.taskId}
                      />
                    </dl>
                    {parentItem && (
                      <p className='mt-3 text-sm'>
                        <RecordLink
                          to={{
                            pathname: `/tasks/${parentItem.taskId}`,
                            search,
                          }}
                        >
                          {parentItem.title}
                        </RecordLink>
                      </p>
                    )}
                  </div>
                  <TurnHistory
                    key={item.taskId}
                    taskId={item.taskId}
                    dates={dates}
                  />
                  {item.parentTaskId === null && (
                    <Subtasks
                      key={item.taskId}
                      taskId={item.taskId}
                      dates={dates}
                    />
                  )}
                </div>
              )}
            </ListFeedback>
            <ListFeedbackActions
              state={state}
              onRetry={task.reload}
              busy={task.loading}
            />
          </>
        )}
      </PageContainer>
    </RouteChildPage>
  );
}

function DetailField({ label, value }: { label: string; value: string }) {
  return (
    <div className='min-w-0'>
      <dt className='text-muted-foreground'>{label}</dt>
      <dd className='mt-0.5 wrap-anywhere whitespace-pre-wrap'>{value}</dd>
    </div>
  );
}

function Subtasks({
  taskId,
  dates,
}: {
  taskId: string;
  dates: Intl.DateTimeFormat;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const page = readHistoryPage(params.get('subtasksPage'));
  const request = useListData<PageResult<TaskView>>(
    `reportedTasks?parentTaskId=${encodeURIComponent(taskId)}&page=${page}`,
  );
  const items = request.data?.data ?? [];
  const state = resolveListState(
    { data: request.data, error: request.error, isPending: request.loading },
    items.length,
  );
  return (
    <section className='space-y-3'>
      <h2 className='text-lg font-semibold'>{t('taskReporting.children')}</h2>
      <ListFeedback state={state} empty={t('taskReporting.emptyChildren')}>
        <ul className='space-y-2'>
          {items.map((item) => (
            <li key={item.taskId} className='rounded-lg border bg-card p-4'>
              <div className='flex flex-wrap justify-between gap-2'>
                <RecordLink
                  className='wrap-anywhere'
                  to={{ pathname: `/tasks/${item.taskId}`, search }}
                >
                  {item.title}
                </RecordLink>
                <TaskStatus outcome={item.outcome} />
              </div>
              <p className='mt-2 text-sm text-muted-foreground'>
                {dates.format(new Date(item.startedAt))} ·{' '}
                {formatDuration(item.durationMs, locale)}
              </p>
            </li>
          ))}
        </ul>
      </ListFeedback>
      <ListFeedbackActions
        state={state}
        onRetry={request.reload}
        busy={request.loading}
      />
      <HistoryPager
        page={page}
        loading={request.loading}
        total={request.data?.meta.total}
        change={(next) =>
          updateHistoryPage(params, setParams, 'subtasksPage', next)
        }
      />
    </section>
  );
}

function TurnHistory({
  taskId,
  dates,
}: {
  taskId: string;
  dates: Intl.DateTimeFormat;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [params, setParams] = useSearchParams();
  const page = readHistoryPage(params.get('turnsPage'));
  const request = useListData<PageResult<ReportView>>(
    `reportedTasks/${encodeURIComponent(taskId)}/reports?page=${page}`,
  );
  const items = request.data?.data ?? [];
  const state = resolveListState(
    { data: request.data, error: request.error, isPending: request.loading },
    items.length,
  );
  return (
    <section className='space-y-3'>
      <h2 className='text-lg font-semibold'>{t('taskReporting.reports')}</h2>
      <ListFeedback state={state} empty={t('taskReporting.emptyTurns')}>
        <ol className='space-y-3'>
          {items.map((turn) => (
            <li key={turn.runId} className='rounded-lg border bg-card p-4'>
              <div className='flex flex-wrap justify-between gap-2'>
                <h3 className='min-w-0 font-medium wrap-anywhere'>
                  {turn.summary}
                </h3>
                <StatusBadge
                  size='sm'
                  tone={
                    turn.status === 'exception'
                      ? 'warning'
                      : turn.status === 'ended'
                        ? 'success'
                        : 'neutral'
                  }
                >
                  {t(`taskReporting.${turn.status}`)}
                </StatusBadge>
              </div>
              <dl className='mt-3 grid gap-3 text-sm sm:grid-cols-2'>
                <DetailField
                  label={t('taskReporting.source')}
                  value={turn.source}
                />
                <DetailField
                  label={t('taskReporting.session')}
                  value={turn.sessionId}
                />
                <DetailField
                  label={t('taskReporting.startedAt')}
                  value={dates.format(new Date(turn.startedAt))}
                />
                <DetailField
                  label={t('taskReporting.finishedAt')}
                  value={
                    turn.finishedAt
                      ? dates.format(new Date(turn.finishedAt))
                      : '—'
                  }
                />
                <DetailField
                  label={t('taskReporting.duration')}
                  value={formatDuration(turn.durationMs, locale)}
                />
                <DetailField
                  label={t('taskReporting.runId')}
                  value={turn.runId}
                />
                {turn.result !== null && (
                  <DetailField
                    label={t('taskReporting.result')}
                    value={turn.result}
                  />
                )}
                {turn.reason !== null && (
                  <DetailField
                    label={t('taskReporting.reason')}
                    value={turn.reason}
                  />
                )}
                {turn.taskOutcome && (
                  <DetailField
                    label={t('taskReporting.closedAs')}
                    value={t(`taskReporting.${turn.taskOutcome}`)}
                  />
                )}
              </dl>
            </li>
          ))}
        </ol>
      </ListFeedback>
      <ListFeedbackActions
        state={state}
        onRetry={request.reload}
        busy={request.loading}
      />
      <HistoryPager
        page={page}
        loading={request.loading}
        total={request.data?.meta.total}
        change={(next) =>
          updateHistoryPage(params, setParams, 'turnsPage', next)
        }
      />
    </section>
  );
}

function readHistoryPage(raw: string | null): number {
  const page = Number(raw);
  return Number.isSafeInteger(page) && page > 0 && page <= 1_000_000 ? page : 1;
}

function updateHistoryPage(
  params: URLSearchParams,
  setParams: (next: URLSearchParams) => void,
  key: string,
  page: number,
) {
  const next = new URLSearchParams(params);
  if (page === 1) next.delete(key);
  else next.set(key, String(page));
  setParams(next);
}

function HistoryPager({
  page,
  loading,
  total,
  change,
}: {
  page: number;
  loading: boolean;
  total?: number;
  change: (page: number) => void;
}) {
  const { t } = useTranslation();
  const pages = Math.max(1, Math.ceil((total ?? 0) / 20));
  if (page === 1 && pages === 1) return null;
  return (
    <div className='flex items-center justify-end gap-2'>
      <Button
        size='icon'
        variant='outline'
        aria-label={t('dataTable.previousPage')}
        disabled={page === 1 || loading}
        onClick={() => change(Math.min(page - 1, pages))}
      >
        <ChevronLeft />
      </Button>
      <span className='text-sm tabular-nums'>
        {page} / {pages}
      </span>
      <Button
        size='icon'
        variant='outline'
        aria-label={t('dataTable.nextPage')}
        disabled={page >= pages || loading}
        onClick={() => change(page + 1)}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
