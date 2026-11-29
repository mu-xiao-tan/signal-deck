import { defineSeed } from '@nocobase/db';
import type { PermissionGrant } from '@nocobase/authorization/core';

export default defineSeed({
  name: '202611290002_task_reporting_page',
  async run({ query }) {
    const role = await query.selectFrom('authorizationPermissionSets').select(['id', 'grants']).where('key', '=', 'signal-deck-task-reporter').executeTakeFirst();
    if (!role) return;
    let grants: unknown = role.grants;
    while (typeof grants === 'string') grants = JSON.parse(grants) as unknown;
    if (!Array.isArray(grants)) throw new Error('Invalid task reporter grants.');
    const current = grants as PermissionGrant[];
    const id = 'signalDeck.taskReporting';
    if (!current.some((grant) => grant.resource.type === 'composite' && grant.resource.id === id && grant.actions.some(({ action }) => action === 'view')) || current.some((grant) => grant.resource.type === 'page' && grant.resource.id === id)) return;
    // 补上原角色新页面的入口，不改已有数据范围和角色分配。
    await query.updateTable('authorizationPermissionSets').set({
      grants: JSON.stringify([...current, { resource: { type: 'page', id }, actions: [{ action: 'access' }] }]),
      updatedAt: new Date(),
    }).where('id', '=', role.id).execute();
  },
});
