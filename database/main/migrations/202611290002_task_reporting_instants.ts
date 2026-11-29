import { defineMigration } from '@nocobase/db';

export default defineMigration({
  name: '202611290002_task_reporting_instants',
  async up({ builder }) {
    // 上报时刻需要跨时区保存同一绝对时间，而不是数据库主机的墙钟时间。
    await builder.alterCollection('reportedTasks', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz' });
      t.alterField('finishedAt', { type: 'datetimeTz' });
      t.alterField('lastStartedAt', { type: 'datetimeTz' });
    });
    await builder.alterCollection('taskReports', (t) => {
      t.alterField('startedAt', { type: 'datetimeTz' });
      t.alterField('finishedAt', { type: 'datetimeTz' });
    });
  },
  async down({ builder }) {
    await builder.alterCollection('taskReports', (t) => {
      t.alterField('startedAt', { type: 'datetime', nullable: false, precision: 3 });
      t.alterField('finishedAt', { type: 'datetime', nullable: true, precision: 3 });
    });
    await builder.alterCollection('reportedTasks', (t) => {
      t.alterField('startedAt', { type: 'datetime', nullable: false, precision: 3 });
      t.alterField('finishedAt', { type: 'datetime', nullable: true, precision: 3 });
      t.alterField('lastStartedAt', { type: 'datetime', nullable: false, precision: 3 });
    });
  },
});
