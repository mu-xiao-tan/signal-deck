import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { authorizationToken } from '@nocobase/app-plugin-authorization/server';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { userManagementServiceToken } from '@nocobase/app-plugin-users/server/tokens';
import { defineStandaloneServer } from '@nocobase/app-server/node';
import { defineServerPlugins } from '@nocobase/app-server/plugins';
import {
  resolveAppRuntime,
  startApplicationInScope,
} from '@nocobase/app-server/runtime';
import { createAppTest } from '@nocobase/app-testing/server';
import type { PermissionGrant } from '@nocobase/authorization/core';
import { createApp } from '../../server/app.js';
import appRuntime from '../../server/runtime.js';
import { createStandaloneServer } from '../../server/standalone.js';

const config = {
  app: { publicOrigin: 'http://localhost' },
  auth: { secret: 'test-platform-settings-0bd0wsskaownf' },
};
const test = createAppTest({ createServer: createStandaloneServer, config });

function write(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: {
      'content-type': 'application/json',
      'idempotency-key': `${Date.now()}.${randomUUID()}`,
      origin: 'http://localhost',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

async function expectStatus(response: Response, status: number): Promise<void> {
  if (response.status !== status) {
    throw new Error(
      `Expected HTTP ${status}, received ${response.status}: ${await response.text()}`,
    );
  }
}

test('keeps platform settings and unrestricted accounts out of delegated grants', async ({
  app,
  request,
  testApp,
}) => {
  const root = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const users = app.container.resolve(userManagementServiceToken);
  const sets = app.container.resolve(authorizationToken).permissionSets;
  const delegatedRole = 'application-admin';
  const appRole = 'application-reader';
  const grant = (
    type: string,
    id: string,
    ...actions: string[]
  ): PermissionGrant => ({
    resource: { type, id },
    actions: actions.map((action) => ({ action })),
  });
  await sets.create({
    key: delegatedRole,
    title: 'System Administrator', // A misleading title must not confer ROOT.
    grants: [
      grant('settings', 'foundation.plugins', 'read'),
      grant('settings', 'agents.services', 'read', 'manage'),
      grant('settings', '*', 'read', 'manage', 'update', 'assign', 'check'),
      grant('page', '*', 'access'),
      grant(
        'user',
        '*',
        'read',
        'assign-role',
        'update',
        'reset-password',
        'disable',
      ),
    ],
  });
  await sets.create({ key: appRole, grants: [grant('user', '*', 'read')] });
  const password = 'platform-test-p4ssword';
  const delegate = await users.create({
    name: 'App Admin',
    username: 'appadmin',
    email: 'appadmin@example.test',
    password,
    roleScopes: { app: [delegatedRole] },
  });
  const ordinary = await users.create({
    name: 'Member',
    username: 'appmember',
    email: 'appmember@example.test',
    password,
    roleScopes: { app: [] },
  });
  const admin = await signIn(testApp, { username: 'appadmin', password });
  const member = await signIn(testApp, { username: 'appmember', password });

  const platformReads = [
    '/foundation/plugins',
    '/databaseExplorer/connections',
    '/authentication/settings',
    '/file/storage',
    '/notifications/channels',
    '/notifications/deliveries',
    '/notifications/kinds',
    '/notifications/logs',
    '/agents/actions',
    '/agents/services',
    '/agents/skills',
    '/agents/prices',
  ];
  for (const path of platformReads) {
    await expectStatus(await request(path), 401);
    await expectStatus(await admin.fetch(path), 403);
    await expectStatus(await root.fetch(path), 200);
  }

  const snapshot = await admin.fetch('/authorization/permissions');
  await expectStatus(snapshot, 200);
  const { data: permissions } = await snapshot.json();
  expect(permissions).toMatchObject({
    unrestricted: false,
    permissions: expect.arrayContaining([
      {
        resource: { type: 'user', id: '*' },
        actions: expect.arrayContaining(['read']),
      },
    ]),
  });
  expect(permissions.permissions).not.toContainEqual(
    expect.objectContaining({
      resource: { type: 'settings', id: 'foundation.plugins' },
    }),
  );
  const legacyGrants = await root.fetch(
    `/authorization/permissionSets/${delegatedRole}`,
  );
  await expectStatus(legacyGrants, 200);
  expect((await legacyGrants.json()).data.grants).toEqual(
    expect.arrayContaining([grant('settings', 'foundation.plugins', 'read')]),
  );

  // Permission-gated operations do not move or leak into otherwise shared APIs.
  await expectStatus(
    await admin.fetch('/file/disks/local/check', write('POST')),
    403,
  );
  await expectStatus(
    await admin.fetch('/notifications/channels/test/test', write('POST')),
    403,
  );
  await expectStatus(
    await admin.fetch('/agents/chatSettings', write('PATCH', {})),
    403,
  );
  await expectStatus(
    await admin.fetch(
      '/agents/runners/registrationTokens',
      write('POST', { trust: 'team' }),
    ),
    403,
  );
  const sharedToken = await root.fetch(
    '/agents/runners/registrationTokens',
    write('POST', { trust: 'team' }),
  );
  await expectStatus(sharedToken, 201);
  const { id: sharedId } = (await sharedToken.json()).data;
  const personalToken = await admin.fetch(
    '/agents/runners/registrationTokens',
    write('POST', { trust: 'ownerOnly' }),
  );
  await expectStatus(personalToken, 201);
  const { id: ownId } = (await personalToken.json()).data;
  const delegatedTokens = await admin.fetch(
    '/agents/runners/registrationTokens',
  );
  await expectStatus(delegatedTokens, 200);
  expect((await delegatedTokens.json()).data).toMatchObject([
    { id: ownId, createdById: delegate.id, trust: 'ownerOnly' },
  ]);
  const rootTokens = await root.fetch('/agents/runners/registrationTokens');
  await expectStatus(rootTokens, 200);
  expect((await rootTokens.json()).data).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: sharedId })]),
  );

  for (const path of [
    '/users/me/preferences',
    '/authentication/providers',
    '/notifications/preferences',
    '/notificationInApp/messages',
    '/agents/chatPreferences',
    '/agents/chatSettings',
    '/agents/models',
    '/agents/runners',
    '/agents/usage',
  ]) {
    await expectStatus(await member.fetch(path), 200);
  }
  await expectStatus(await admin.fetch('/users'), 200);
  await expectStatus(await member.fetch('/users'), 403);

  const rootAssignments = '/authorization/permissionSets/root/assignments';
  const assign = write('POST', { subject: { type: 'user', id: ordinary.id } });
  await expectStatus(await request(rootAssignments, assign), 401);
  await expectStatus(await admin.fetch(rootAssignments, assign), 403);
  await expectStatus(
    await admin.fetch(
      '/authorization/permissionSets/%72oot/assignments',
      assign,
    ),
    403,
  );
  await expectStatus(
    await admin.fetch(
      '/authorization/permissionSets/root',
      write('PATCH', { title: 'Changed' }),
    ),
    403,
  );
  await expectStatus(
    await admin.fetch(
      `/users/${root.user.id}/resetPassword`,
      write('POST', { password }),
    ),
    403,
  );
  await expectStatus(
    await admin.fetch(
      `/users/${root.user.id}`,
      write('PATCH', { email: 'replacement@example.test' }),
    ),
    403,
  );
  const forbiddenUserAssign = await admin.fetch(
    `/users/${ordinary.id}/roleScopes/app`,
    write('PUT', { value: ['root'] }),
  );
  await expectStatus(forbiddenUserAssign, 400);
  expect((await forbiddenUserAssign.json()).error.reason).toBe(
    'PROTECTED_ROLE_ASSIGNMENT',
  );
  await expectStatus(await member.fetch('/foundation/plugins'), 403);

  const addRoot = await root.fetch(rootAssignments, assign);
  await expectStatus(addRoot, 201);
  const { id: rootAssignmentId } = (await addRoot.json()).data;
  const revokeRoot = `${rootAssignments}/${encodeURIComponent(rootAssignmentId)}`;
  await expectStatus(await admin.fetch(revokeRoot, write('DELETE')), 403);
  await expectStatus(
    await admin.fetch(`/users/${ordinary.id}/disable`, write('POST')),
    403,
  );
  await expectStatus(await member.fetch('/foundation/plugins'), 200);
  await expectStatus(await root.fetch(revokeRoot, write('DELETE')), 204);
  await expectStatus(await member.fetch('/foundation/plugins'), 403);

  const appAssignments = `/authorization/permissionSets/${appRole}/assignments`;
  const addAppRole = await admin.fetch(appAssignments, assign);
  await expectStatus(addAppRole, 201);
  const { id: appAssignmentId } = (await addAppRole.json()).data;
  await expectStatus(await member.fetch('/users'), 200);
  await expectStatus(
    await admin.fetch(
      `${appAssignments}/${encodeURIComponent(appAssignmentId)}`,
      write('DELETE'),
    ),
    204,
  );
  await expectStatus(await member.fetch('/users'), 403);
  await expectStatus(
    await admin.fetch(
      `/users/${ordinary.id}/roleScopes/app`,
      write('PUT', { value: [appRole] }),
    ),
    200,
  );
  await expectStatus(await member.fetch('/users'), 200);
  await expectStatus(await member.fetch('/foundation/plugins'), 403);
});

const withoutExplorer = {
  ...appRuntime,
  plugins: defineServerPlugins(
    appRuntime.plugins.plugins.filter(
      (plugin) =>
        plugin.packageName !== '@nocobase/app-plugin-database-explorer',
    ),
  ),
};
const withoutExplorerTest = createAppTest({
  config,
  createServer: defineStandaloneServer({
    rootDir: fileURLToPath(new URL('../..', import.meta.url)),
    appRuntime: withoutExplorer,
    async createServer(scope) {
      const runtime = await resolveAppRuntime(withoutExplorer, scope);
      return startApplicationInScope(scope, createApp(runtime));
    },
  }).create,
});

withoutExplorerTest(
  'does not mount a platform route when its plugin is unregistered',
  async ({ testApp }) => {
    const root = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
    await expectStatus(await root.fetch('/databaseExplorer/connections'), 404);
    await expectStatus(await root.fetch('/foundation/plugins'), 200);
  },
);
