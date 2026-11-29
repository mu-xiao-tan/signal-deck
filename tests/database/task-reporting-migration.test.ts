import path from 'node:path';
import { describeMigration } from '@nocobase/app-testing/server';
import { expect } from 'vitest';

const sources = [
  {
    packageName: 'task-reporting-test',
    directory: path.resolve(
      import.meta.dirname,
      '../../database/main/migrations',
    ),
  },
];

describeMigration('202611290001_create_task_reporting', {
  sources,
  up: async ({ connection, expectCollection }) => {
    await expectCollection('reportedTasks').toHaveField('finishedAt', {
      nullable: true,
    });
    await expectCollection('taskReports').toHaveField('reason', {
      nullable: true,
    });
    const turn = {
      id: 'turn',
      ownerId: 'owner',
      taskId: 'missing',
      source: 'OMP',
      sessionId: 'session',
      summary: '开始',
      startedAt: new Date(),
    };
    await expect(
      connection.query.insertInto('taskReports').values(turn).execute(),
    ).rejects.toThrow();
    await connection.query
      .insertInto('reportedTasks')
      .values({
        id: 'task',
        ownerId: 'owner',
        title: '任务',
        startedAt: turn.startedAt,
        lastStartedAt: turn.startedAt,
      })
      .execute();
    await connection.query
      .insertInto('taskReports')
      .values({ ...turn, taskId: 'task' })
      .execute();
    expect(
      await connection.query
        .selectFrom('taskReports')
        .select('taskId')
        .execute(),
    ).toEqual([{ taskId: 'task' }]);
  },
  down: async ({ expectCollection }) => {
    await expectCollection('taskReports').not.toExist();
    await expectCollection('reportedTasks').not.toExist();
  },
});

describeMigration('202611290002_task_reporting_instants', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('reportedTasks').toHaveField('finishedAt', {
      type: 'datetimeTz',
      nullable: true,
    });
    await expectCollection('taskReports').toHaveField('startedAt', {
      type: 'datetimeTz',
      nullable: true,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('reportedTasks').toHaveField('finishedAt', {
      type: 'datetime',
      nullable: true,
    });
    await expectCollection('taskReports').toHaveField('startedAt', {
      type: 'datetime',
      nullable: false,
    });
  },
});

describeMigration('202611290003_require_task_reporting_start', {
  sources,
  up: async ({ expectCollection }) => {
    await expectCollection('reportedTasks').toHaveField('startedAt', {
      type: 'datetimeTz',
      nullable: false,
    });
    await expectCollection('reportedTasks').toHaveField('lastStartedAt', {
      type: 'datetimeTz',
      nullable: false,
    });
    await expectCollection('taskReports').toHaveField('startedAt', {
      type: 'datetimeTz',
      nullable: false,
    });
  },
  down: async ({ expectCollection }) => {
    await expectCollection('reportedTasks').toHaveField('startedAt', {
      nullable: true,
    });
    await expectCollection('taskReports').toHaveField('startedAt', {
      nullable: true,
    });
  },
});
