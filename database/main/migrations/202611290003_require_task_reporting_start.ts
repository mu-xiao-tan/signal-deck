import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611290003_require_task_reporting_start',
  async up({ builder }) {
    // 修改时刻类型的迁移可能重建列并清除非空约束，尤其是 SQLite。
    await builder.alterCollection('reportedTasks', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz', nullable: false, precision: 3 });
      t.alterField('lastStartedAt', { type: 'datetimeTz', nullable: false, precision: 3 });
    });
    await builder.alterCollection('taskReports', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz', nullable: false, precision: 3 });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('taskReports', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz', nullable: true });
    });
    await builder.alterCollection('reportedTasks', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz', nullable: true });
      t.alterField('lastStartedAt', { type: 'datetimeTz', nullable: true });
    });
  },
});
