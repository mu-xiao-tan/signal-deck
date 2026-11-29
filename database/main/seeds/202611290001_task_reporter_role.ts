import { encodeAuthorizationTitle } from '@nocobase/authorization/core';
import { definePermissionSet } from '@nocobase/authorization/permission-sets';
import { defineSeed } from '@nocobase/db';

export default defineSeed({
  name: '202611290001_task_reporter_role',
  async run({ query }) {
    const scope = { tasks: 'recordsIOwn', reports: 'recordsIOwn' } as const;
    const role = definePermissionSet('signal-deck-task-reporter')
      .title({ key: 'taskReporting.role', ns: 'signal-deck' })
      .grant({
        resource: { type: 'composite', id: 'signalDeck.taskReporting' },
        actions: ['view', 'start', 'finish'].map((action) => ({
          action,
          policy: { type: 'composite', scopes: scope },
        })),
      })
      .grant({
        resource: { type: 'settings', id: 'personalApiKeys' },
        actions: [{ action: 'create' }],
      })
      .build();
    if (await query.selectFrom('authorizationPermissionSets').where('key', '=', role.key).exists()) return;
    const now = new Date();
    await query.insertInto('authorizationPermissionSets').values({
      id: role.key,
      key: role.key,
      title: encodeAuthorizationTitle(role.title),
      grants: JSON.stringify(role.grants),
      createdAt: now,
      updatedAt: now,
    }).execute();
  },
});
