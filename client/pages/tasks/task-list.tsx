import { resolveListState } from '@nocobase/app-client';
import { useLocale, useTranslation } from '@nocobase/i18n/client';
import type { ColumnDef } from '@tanstack/react-table';
import { useMemo } from 'react';
import { useLocation } from 'react-router';
import { DataTable } from '#components/data-table';
import { RecordLink } from '#components/record-link';
import { StatusBadge } from '#components/status-badge';
import { useListData } from '#hooks/use-list-data';
import { useListLocation } from '#hooks/use-list-location';
import {
  readTableUrlState,
  useTableUrlState,
} from '#hooks/use-table-url-state';
import type { TaskView } from '../../../server/task-reporting-contract.js';
import { formatDuration } from './format-duration.js';

export type PageResult<T> = { data: T[]; meta: { total: number } };
const tableOptions = { sortColumns: [], defaultPageSize: 20 };

export function TaskStatus({ outcome }: { outcome: TaskView['outcome'] }) {
  const { t } = useTranslation();
  return (
    <StatusBadge
      size='sm'
      tone={
        outcome === 'succeeded'
          ? 'success'
          : outcome === 'failed'
            ? 'warning'
            : 'neutral'
      }
    >
      {t(`taskReporting.${outcome ?? 'open'}`)}
    </StatusBadge>
  );
}

export function TaskList() {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { search } = useLocation();
  const { params, active } = useListLocation();
  const { pageIndex, pageSize } = readTableUrlState(
    params,
    tableOptions,
  ).paginationState;
  const query = new URLSearchParams({
    page: String(Math.min(pageIndex + 1, 1_000_000)),
    pageSize: String(pageSize),
  });
  const path = `reportedTasks?${query}`;
  const request = useListData<PageResult<TaskView>>(path, {
    active,
    keepPreviousData: true,
  });
  const rows = request.data?.data ?? [];
  const total = request.data?.meta.total;
  const { error, ...table } = useTableUrlState({
    ...tableOptions,
    active,
    rowCount: !request.loading && !request.error ? total : undefined,
    revision: request.revision,
  });
  const date = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
    [locale],
  );
  const columns = useMemo<ColumnDef<TaskView>[]>(
    () => [
      {
        id: 'title',
        header: t('taskReporting.title'),
        cell: ({ row }) => (
          <RecordLink
            className='break-words'
            to={{ pathname: `/tasks/${row.original.taskId}`, search }}
          >
            {row.original.title}
          </RecordLink>
        ),
      },
      {
        id: 'status',
        header: t('taskReporting.status'),
        cell: ({ row }) => <TaskStatus outcome={row.original.outcome} />,
      },
      {
        id: 'startedAt',
        header: t('taskReporting.startedAt'),
        cell: ({ row }) => date.format(new Date(row.original.startedAt)),
      },
      {
        id: 'duration',
        header: t('taskReporting.duration'),
        cell: ({ row }) => formatDuration(row.original.durationMs, locale),
      },
    ],
    [date, locale, search, t],
  );
  return (
    <DataTable
      {...table}
      manualPagination
      showSelectedCount={false}
      actionsColumnId={null}
      columns={columns}
      data={rows}
      rowCount={total}
      getRowId={(row) => row.taskId}
      loading={active && request.loading}
      loadingIdentity={path}
      listState={resolveListState(
        {
          data: request.data,
          error: error ?? request.error,
          isPending: request.loading,
          isPlaceholderData: request.path !== path,
        },
        rows.length,
      )}
      emptyMessage={t('taskReporting.empty')}
      onRetry={request.reload}
      renderCard={({ original }) => (
        <div className='min-w-0 space-y-2'>
          <div className='flex flex-wrap items-start justify-between gap-2'>
            <RecordLink
              className='min-w-0 break-all'
              to={{ pathname: `/tasks/${original.taskId}`, search }}
            >
              {original.title}
            </RecordLink>
            <TaskStatus outcome={original.outcome} />
          </div>
          <p className='text-sm text-muted-foreground'>
            {t('taskReporting.startedAt')} ·{' '}
            {date.format(new Date(original.startedAt))}
          </p>
          <p className='text-sm text-muted-foreground'>
            {t('taskReporting.duration')} ·{' '}
            {formatDuration(original.durationMs, locale)}
          </p>
        </div>
      )}
    />
  );
}
