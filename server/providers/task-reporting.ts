import { randomUUID } from 'node:crypto';
import type { Application } from '@nocobase/app-server/application';
import { ApiError } from '@nocobase/app-server/router';
import {
  authorizationToken,
  defineDatabasePermission,
} from '@nocobase/app-plugin-authorization/server';
import { defineCompositeResource } from '@nocobase/authorization/core';
import type { DatabaseConnection, RepositoryPolicy } from '@nocobase/db';
import { ServiceProvider } from '@nocobase/service-provider';
import type {
  FinishReportInput,
  StartReportInput,
  ReportView,
  TaskView,
} from '../task-reporting-contract.js';

const tasksTable = 'reportedTasks';
const reportsTable = 'taskReports';
export const reportingResource = {
  type: 'composite',
  id: 'signalDeck.taskReporting',
} as const;
const ns = 'signal-deck';
const tasksTitle = { key: 'taskReporting.tasks', ns };
const tasks = defineDatabasePermission((p) =>
  p
    .collection(tasksTable)
    .read([
      'id',
      'ownerId',
      'parentTaskId',
      'title',
      'startedAt',
      'finishedAt',
      'outcome',
    ]),
);
const reports = defineDatabasePermission((p) =>
  p
    .collection(reportsTable)
    .read([
      'id',
      'ownerId',
      'taskId',
      'source',
      'sessionId',
      'summary',
      'startedAt',
      'finishedAt',
      'status',
      'result',
      'reason',
      'taskOutcome',
    ]),
);
export const taskReporting = defineCompositeResource(
  reportingResource.id,
  (r) =>
    r
      .title(tasksTitle)
      .action('view', (a) =>
        a
          .title({ key: 'taskReporting.view', ns })
          .grant('tasks', tasks)
          .grant('reports', reports),
      )
      .action('start', (a) =>
        a
          .title({ key: 'taskReporting.start', ns })
          .grant(
            'tasks',
            tasks
              .create([
                'id',
                'ownerId',
                'parentTaskId',
                'title',
                'startedAt',
                'lastStartedAt',
              ])
              .update(['lastStartedAt']),
          )
          .grant(
            'reports',
            reports.create([
              'id',
              'ownerId',
              'taskId',
              'source',
              'sessionId',
              'summary',
              'startedAt',
            ]),
          ),
      )
      .action('finish', (a) =>
        a
          .title({ key: 'taskReporting.finish', ns })
          .grant('tasks', tasks.update(['finishedAt', 'outcome']))
          .grant(
            'reports',
            reports.update([
              'finishedAt',
              'status',
              'result',
              'reason',
              'taskOutcome',
            ]),
          ),
      ),
);

export default class TaskReportingProvider extends ServiceProvider<Application> {
  readonly name = 'app/task-reporting';

  override async boot(): Promise<void> {
    const authz = this.app.container.resolve(authorizationToken);
    authz.database.collections.add({
      name: tasksTable,
      title: tasksTitle,
      actions: ['read', 'create', 'update'],
    });
    authz.database.collections.add({
      name: reportsTable,
      title: { key: 'taskReporting.reports', ns },
      actions: ['read', 'create', 'update'],
    });
    const reference = authz.compositeResources.define(taskReporting);
    authz.ui.sections.add({
      name: 'signalDeck',
      title: 'Signal Deck',
      parent: 'business',
    });
    authz.ui.place(reference, { section: 'signalDeck' });
    authz.credentials.templates.add({
      id: 'signalDeck.taskReporter',
      title: { key: 'taskReporting.reporter', ns },
      description: { key: 'taskReporting.reporterDescription', ns },
      grants: [{ resource: reportingResource, actions: ['start', 'finish'] }],
    });
  }
}

type Outcome = 'succeeded' | 'failed';
type Task = {
  id: string;
  ownerId: string;
  parentTaskId: string | null;
  title: string;
  startedAt: string | Date;
  finishedAt: string | Date | null;
  outcome: Outcome | null;
  lastStartedAt: string | Date;
};
type Report = {
  id: string;
  ownerId: string;
  taskId: string;
  source: string;
  sessionId: string;
  summary: string;
  startedAt: string | Date;
  finishedAt: string | Date | null;
  status: 'ended' | 'exception' | null;
  result: string | null;
  reason: string | null;
  taskOutcome: Outcome | null;
};

type Access = {
  ownerId: string;
  tasks: RepositoryPolicy;
  reports: RepositoryPolicy;
};
const domain = 'signal-deck';
const taskClosed = () =>
  new ApiError({
    status: 'FAILED_PRECONDITION',
    reason: 'TASK_ALREADY_CLOSED',
    domain,
    message: 'The task is already closed.',
  });
const reportClosed = () =>
  new ApiError({
    status: 'ALREADY_EXISTS',
    reason: 'TASK_REPORT_ALREADY_FINISHED',
    domain,
    message: 'The turn already has a different result.',
  });

function taskData(row: Partial<Task>): TaskView {
  const { id, parentTaskId, title, startedAt, finishedAt, outcome } = row;
  if (
    !id ||
    parentTaskId === undefined ||
    title === undefined ||
    !startedAt ||
    finishedAt === undefined ||
    outcome === undefined
  ) {
    throw new Error('The task projection is incomplete.');
  }
  const start = new Date(startedAt);
  const finish = finishedAt === null ? null : new Date(finishedAt);
  return {
    taskId: id,
    parentTaskId,
    title,
    startedAt: start.toISOString(),
    finishedAt: finish?.toISOString() ?? null,
    durationMs: finish ? finish.getTime() - start.getTime() : null,
    outcome,
  };
}

function reportData(row: Partial<Report>): ReportView {
  const {
    id,
    taskId,
    startedAt,
    finishedAt,
    status,
    result,
    reason,
    taskOutcome,
    source,
    sessionId,
    summary,
  } = row;
  if (
    !id ||
    !taskId ||
    !startedAt ||
    finishedAt === undefined ||
    status === undefined ||
    result === undefined ||
    reason === undefined ||
    taskOutcome === undefined ||
    source === undefined ||
    sessionId === undefined ||
    summary === undefined
  ) {
    throw new Error('The turn projection is incomplete.');
  }
  const start = new Date(startedAt);
  const finish = finishedAt === null ? null : new Date(finishedAt);
  return {
    runId: id,
    taskId,
    source,
    sessionId,
    summary,
    startedAt: start.toISOString(),
    finishedAt: finish?.toISOString() ?? null,
    durationMs: finish ? finish.getTime() - start.getTime() : null,
    status: status ?? 'unreported',
    result,
    reason,
    taskOutcome,
  };
}

export class TaskReporting {
  constructor(
    readonly connection: DatabaseConnection,
    readonly access: Access,
  ) {}

  private tasks() {
    return this.connection
      .repository<Task>(tasksTable)
      .withPolicy(this.access.tasks);
  }

  private reports() {
    return this.connection
      .repository<Report>(reportsTable)
      .withPolicy(this.access.reports);
  }

  async task(taskId: string) {
    const row = await this.tasks().findOne({
      filter: { id: taskId, ownerId: this.access.ownerId },
    });
    if (!row)
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'TASK_NOT_FOUND',
        domain,
        message: 'The task was not found.',
      });
    return taskData(row);
  }

  async report(runId: string) {
    const row = await this.reports().findOne({
      filter: { id: runId, ownerId: this.access.ownerId },
    });
    if (!row)
      throw new ApiError({
        status: 'NOT_FOUND',
        reason: 'TASK_REPORT_NOT_FOUND',
        domain,
        message: 'The turn was not found.',
      });
    return reportData(row);
  }

  async start(input: StartReportInput) {
    const startedAt = new Date();
    const ownerId = this.access.ownerId;
    const existingId =
      input.kind === 'main'
        ? undefined
        : input.kind === 'child'
          ? input.parentTaskId
          : input.taskId;
    let existing: TaskView | undefined;
    if (existingId) {
      try {
        existing = await this.task(existingId);
      } catch (error) {
        if (!(error instanceof ApiError) || error.reason !== 'TASK_NOT_FOUND')
          throw error;
        const field = input.kind === 'child' ? 'parentTaskId' : 'taskId';
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'TASK_REFERENCE_NOT_FOUND',
          domain,
          message: 'The referenced task was not found.',
          fieldViolations: [
            {
              field,
              description:
                'The referenced task does not exist or is not accessible.',
            },
          ],
        });
      }
      if (input.kind === 'child' && existing.parentTaskId !== null) {
        throw new ApiError({
          status: 'INVALID_ARGUMENT',
          reason: 'TASK_PARENT_NOT_MAIN',
          domain,
          message: 'A child task must reference a main task.',
          fieldViolations: [
            {
              field: 'parentTaskId',
              description: 'Use the ID of a main task.',
            },
          ],
        });
      }
      // 与结单竞争同一条数据库记录；不能仅凭之前的读取允许新轮次。
      const reservation = await this.tasks().updateMany({
        filter: { id: existingId, ownerId, outcome: null },
        values: { lastStartedAt: startedAt },
      });
      if (!reservation.updatedCount) throw taskClosed();
    }
    const parentTaskId =
      input.kind === 'child'
        ? input.parentTaskId
        : (existing?.parentTaskId ?? null);
    let taskId: string;
    if (input.kind === 'continue') {
      taskId = input.taskId;
    } else {
      taskId = randomUUID();
      await this.tasks().createOne({
        values: {
          id: taskId,
          ownerId,
          parentTaskId,
          title: input.title,
          startedAt,
          lastStartedAt: startedAt,
        },
      });
    }
    const runId = randomUUID();
    await this.reports().createOne({
      values: {
        id: runId,
        ownerId,
        taskId,
        source: input.source,
        sessionId: input.sessionId,
        summary: input.summary,
        startedAt,
      },
    });
    return { runId, taskId, parentTaskId, startedAt: startedAt.toISOString() };
  }

  async finish(runId: string, input: FinishReportInput) {
    const previous = await this.report(runId);
    const reason = input.status === 'exception' ? input.reason : null;
    const taskOutcome = input.taskOutcome ?? null;
    const { taskId } = previous;
    if (previous.finishedAt !== null) {
      if (
        previous.status !== input.status ||
        previous.result !== input.result ||
        previous.reason !== reason ||
        previous.taskOutcome !== taskOutcome
      )
        throw reportClosed();
      return previous;
    }
    const ownerId = this.access.ownerId;
    const now = new Date(Math.max(Date.now(), Date.parse(previous.startedAt)));
    const updated = await this.reports().updateMany({
      filter: { id: runId, ownerId, status: null },
      values: {
        finishedAt: now,
        status: input.status,
        result: input.result,
        reason,
        taskOutcome,
      },
    });
    if (!updated.updatedCount) {
      const current = await this.report(runId);
      if (
        current.status !== input.status ||
        current.result !== input.result ||
        current.reason !== reason ||
        current.taskOutcome !== taskOutcome
      )
        throw reportClosed();
      return current;
    }
    if (taskOutcome) {
      const closed = await this.tasks().updateMany({
        filter: { id: taskId, ownerId, outcome: null },
        values: { finishedAt: now, outcome: taskOutcome },
      });
      if (!closed.updatedCount) {
        // 其他轮次已结单时仍可上报本轮；不能改写已确认的任务结果。
        const task = await this.task(taskId);
        if (task.outcome !== taskOutcome) throw taskClosed();
      }
    }
    return {
      ...previous,
      finishedAt: now.toISOString(),
      durationMs: now.getTime() - Date.parse(previous.startedAt),
      status: input.status,
      result: input.result,
      reason,
      taskOutcome,
    };
  }

  async listTasks(page: number, pageSize: number, parentTaskId?: string) {
    const repo = this.tasks();
    const filter = {
      ownerId: this.access.ownerId,
      parentTaskId: parentTaskId ?? null,
    };
    const rows = await repo.findMany({
      filter,
      sort: (s) => [s.field('startedAt').desc(), s.field('id').desc()],
      offset: (page - 1) * pageSize,
      limit: pageSize,
    });
    return {
      data: rows.map(taskData),
      meta: { page, pageSize, total: await repo.count({ filter }) },
    };
  }

  async listReports(taskId: string, page: number, pageSize: number) {
    await this.task(taskId);
    const repo = this.reports();
    const filter = { taskId, ownerId: this.access.ownerId };
    const rows = await repo.findMany({
      filter,
      sort: (s) => [s.field('startedAt').desc(), s.field('id').desc()],
      offset: (page - 1) * pageSize,
      limit: pageSize,
    });
    return {
      data: rows.map(reportData),
      meta: { page, pageSize, total: await repo.count({ filter }) },
    };
  }
}
