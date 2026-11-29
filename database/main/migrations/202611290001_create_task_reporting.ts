import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611290001_create_task_reporting',
  async up({ builder }) {
    await builder.createCollection('reportedTasks', (t) => {
      t.string('id', { length: 36 }).notNull();
      t.string('ownerId', { length: 64 }).notNull();
      t.string('parentTaskId', { length: 36 }).nullable();
      t.string('title', { length: 200 }).notNull();
      t.datetime('startedAt', { precision: 3 }).notNull();
      t.datetime('finishedAt', { precision: 3 }).nullable();
      t.string('outcome', { length: 16 }).nullable();
      t.datetime('lastStartedAt', { precision: 3 }).notNull();
      t.primary('id');
      t.index(['ownerId', 'parentTaskId', 'startedAt']);
      t.foreignKey('parentTaskId', {
        references: { collection: 'reportedTasks', fields: ['id'] },
      });
    });
    await builder.createCollection('taskReports', (t) => {
      t.string('id', { length: 36 }).notNull();
      t.string('ownerId', { length: 64 }).notNull();
      t.string('taskId', { length: 36 }).notNull();
      t.string('source', { length: 100 }).notNull();
      t.string('sessionId', { length: 200 }).notNull();
      t.text('summary').notNull();
      t.datetime('startedAt', { precision: 3 }).notNull();
      t.datetime('finishedAt', { precision: 3 }).nullable();
      t.string('status', { length: 16 }).nullable();
      t.text('result').nullable();
      t.text('reason').nullable();
      t.string('taskOutcome', { length: 16 }).nullable();
      t.primary('id');
      t.index(['taskId', 'startedAt']);
      t.foreignKey('taskId', {
        references: { collection: 'reportedTasks', fields: ['id'] },
      });
    });
  },
  async down({ builder }) {
    await builder.dropCollection('taskReports');
    await builder.dropCollection('reportedTasks');
  },
});
