import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import {
  DEFAULT_ADMIN_CREDENTIALS,
  signIn,
} from '@nocobase/app-plugin-authentication/testing';
import { scopedApiKeysToken } from '@nocobase/app-plugin-api-keys/server';
import { createAppTest } from '@nocobase/app-testing/server';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect } from 'vitest';
import { createStandaloneServer } from '../../server/standalone.js';

const test = createAppTest({
  createServer: createStandaloneServer,
  config: {
    app: { publicOrigin: 'http://localhost' },
    auth: { secret: 'test-task-reporting-fixture-not-a-live-credential' },
  },
});
const role = 'signal-deck-task-reporter';
const newOperation = () => `${Date.now()}.${randomUUID()}`;
const json = (body: unknown, key = newOperation()) => ({
  method: 'POST',
  headers: {
    'content-type': 'application/json',
    origin: 'http://localhost',
    'idempotency-key': key,
  },
  body: JSON.stringify(body),
});
const main = {
  kind: 'main',
  title: '修复登录超时',
  source: 'OMP',
  sessionId: 'session-one',
  summary: '定位超时原因',
};

async function data(response: Response, status: number) {
  const body = await response.json();
  if (response.status !== status)
    throw new Error(
      `Expected HTTP ${status}, got ${response.status}: ${JSON.stringify(body)}`,
    );
  return body.data;
}

test('records main and child turns, rejects invalid submissions, and preserves the first result and receipt', async ({
  testApp,
  request,
}) => {
  expect((await request('/taskReports', json(main))).status).toBe(401);
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const operation = newOperation();
  const started = await data(
    await admin.fetch('/taskReports', json(main, operation)),
    201,
  );
  const { taskId, runId } = started;
  expect(started).toMatchObject({
    taskId: expect.any(String),
    runId: expect.any(String),
    parentTaskId: null,
  });
  expect(
    await data(await admin.fetch('/taskReports', json(main, operation)), 201),
  ).toEqual(started);
  const mismatch = await admin.fetch(
    '/taskReports',
    json({ ...main, title: 'Different' }, operation),
  );
  expect(mismatch.status).toBe(409);
  expect((await mismatch.json()).error.reason).toBe('OPERATION_CONFLICT');

  const finishPath = `/taskReports/${runId}/finish`;
  const finishKey = newOperation();
  for (const reason of [undefined, '  ']) {
    const invalid = await admin.fetch(
      finishPath,
      json({ status: 'exception', result: '停止', reason }, finishKey),
    );
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).error.fieldViolations).toContainEqual(
      expect.objectContaining({ field: 'reason' }),
    );
  }
  expect(
    await data(await admin.fetch(`/taskReports/${runId}`), 200),
  ).toMatchObject({ status: 'unreported', finishedAt: null, durationMs: null });
  const failed = {
    status: 'exception',
    result: '定位中断，等待重试',
    reason: '进程超时',
  };
  const first = await data(
    await admin.fetch(finishPath, json(failed, finishKey)),
    200,
  );
  expect(first).toMatchObject(failed);
  expect(first.durationMs).toBeGreaterThanOrEqual(0);
  expect(first.durationMs).toBe(
    Date.parse(first.finishedAt) - Date.parse(started.startedAt),
  );
  expect(
    await data(await admin.fetch(finishPath, json(failed, finishKey)), 200),
  ).toEqual(first);
  expect(await data(await admin.fetch(finishPath, json(failed)), 200)).toEqual(
    first,
  );
  expect(
    (
      await admin.fetch(
        finishPath,
        json({ status: 'ended', result: '不要覆盖' }),
      )
    ).status,
  ).toBe(409);
  expect(
    await data(await admin.fetch(`/reportedTasks/${taskId}`), 200),
  ).toMatchObject({ outcome: null, finishedAt: null });

  const child = await data(
    await admin.fetch(
      '/taskReports',
      json({
        ...main,
        kind: 'child',
        parentTaskId: taskId,
        title: '排查查询延迟',
      }),
    ),
    201,
  );
  const deep = await admin.fetch(
    '/taskReports',
    json({ ...main, kind: 'child', parentTaskId: child.taskId }),
  );
  expect(deep.status).toBe(400);
  expect((await deep.json()).error.reason).toBe('TASK_PARENT_NOT_MAIN');
  const next = await data(
    await admin.fetch(
      '/taskReports',
      json({
        kind: 'continue',
        taskId,
        source: 'OMP',
        sessionId: 'new-session',
        summary: '已确认修法',
      }),
    ),
    201,
  );
  expect(next.taskId).toBe(taskId);
  expect(next.runId).not.toBe(runId);
  const closed = await data(
    await admin.fetch(
      `/taskReports/${next.runId}/finish`,
      json({ status: 'ended', result: '验证通过', taskOutcome: 'succeeded' }),
    ),
    200,
  );
  expect(
    await data(await admin.fetch(`/reportedTasks/${taskId}`), 200),
  ).toMatchObject({
    outcome: 'succeeded',
    finishedAt: closed.finishedAt,
    durationMs: Date.parse(closed.finishedAt) - Date.parse(started.startedAt),
  });
  expect(
    await data(await admin.fetch(`/reportedTasks?parentTaskId=${taskId}`), 200),
  ).toEqual([expect.objectContaining({ taskId: child.taskId, outcome: null })]);
  expect(
    await data(await admin.fetch(`/taskReports/${child.runId}`), 200),
  ).toMatchObject({ status: 'unreported' });
  expect(
    await data(await admin.fetch(`/reportedTasks/${taskId}/reports`), 200),
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        runId,
        sessionId: 'session-one',
        reason: '进程超时',
      }),
      expect.objectContaining({
        runId: next.runId,
        sessionId: 'new-session',
        taskOutcome: 'succeeded',
      }),
    ]),
  );
  const refusing = await admin.fetch(
    '/taskReports',
    json({
      kind: 'continue',
      taskId,
      source: 'OMP',
      sessionId: 's',
      summary: '不应重开',
    }),
  );
  expect(refusing.status).toBe(400);
  expect((await refusing.json()).error.reason).toBe('TASK_ALREADY_CLOSED');
  expect(
    await data(await admin.fetch('/taskReports', json(main, operation)), 201),
  ).toEqual(started);

  const docs = await (await admin.fetch('/swagger')).json();
  expect(
    Object.keys(docs.paths).map((path) => path.replace(/^.*\/api\//, '/')),
  ).toContain('/taskReports/{runId}/finish');
});

test('uses real MCP and scoped API keys; a second account cannot read or finish another account’s turns', async ({
  testApp,
  app,
  request,
}) => {
  const admin = await signIn(testApp, DEFAULT_ADMIN_CREDENTIALS);
  const password = 'task-reporting-fixture-only';
  async function member(username: string, roles: string[]) {
    const user = await data(
      await admin.fetch(
        '/users',
        json({
          username,
          name: username,
          email: `${username}@example.test`,
          password,
          roleScopes: { app: roles },
        }),
      ),
      201,
    );
    return { user, session: await signIn(testApp, { username, password }) };
  }
  const reporter = await member('reporter', [role]);
  const other = await member('otherreporter', [role]);
  const denied = await member('noaccess', []);
  expect((await denied.session.fetch('/taskReports', json(main))).status).toBe(
    403,
  );
  const keys = app.container.resolve(scopedApiKeysToken);
  const identity = await keys.identityOf(reporter.user.id);
  const permissions = await keys.templatePermissions(
    'signalDeck.taskReporter',
    identity,
  );
  const issued = await data(
    await reporter.session.fetch(
      '/apiKeys',
      json({ name: 'MCP test', expiresInDays: 7, permissions }),
    ),
    201,
  );
  const auth = { 'x-api-key': issued.secret };

  // 通过标准 HTTP 传输连接真实应用，而不是启动本地 MCP 转发器。
  const loopback = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const body = Buffer.concat(chunks);
    const response = await testApp.fetch(
      new Request(new URL(req.url!, 'http://localhost'), {
        method: req.method,
        headers: new Headers(
          Object.entries(req.headers).flatMap(([name, value]) =>
            typeof value === 'string'
              ? [[name, value]]
              : (value ?? []).map((item) => [name, item]),
          ),
        ),
        ...(body.length ? { body } : {}),
      }),
    );
    res
      .writeHead(response.status, Object.fromEntries(response.headers))
      .end(Buffer.from(await response.arrayBuffer()));
  });
  loopback.listen(0, '127.0.0.1');
  await once(loopback, 'listening');
  const address = loopback.address();
  if (!address || typeof address === 'string')
    throw new Error('Missing loopback port');
  const url = new URL(
    `${testApp.publicBasePath}/mcp/task-reporting`,
    `http://127.0.0.1:${address.port}`,
  );
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: auth },
  });
  const client = new Client({ name: 'task-reporting-test', version: '1.0.0' });
  try {
    expect((await fetch(url)).status).toBe(401);
    expect(
      (
        await fetch(url, {
          headers: { ...auth, origin: 'https://untrusted.example' },
        })
      ).status,
    ).toBe(403);
    await client.connect(transport);
    expect(client.getInstructions()).toContain('每轮对话开始');
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual([
      'start_task_report',
      'finish_task_report',
    ]);
    const call = async (name: string, args: Record<string, unknown>) => {
      const response = await client.callTool({ name, arguments: args });
      if (response.isError) throw new Error(JSON.stringify(response.content));
      const content = response.content;
      if (!Array.isArray(content) || content[0]?.type !== 'text')
        throw new Error('Expected a text result');
      return JSON.parse(content[0].text).data;
    };
    const started = await call('start_task_report', {
      operationKey: newOperation(),
      report: main,
    });
    const invalid = await client.callTool({
      name: 'finish_task_report',
      arguments: {
        operationKey: newOperation(),
        runId: started.runId,
        report: { status: 'exception', result: '中断' },
      },
    });
    expect(invalid.isError).toBe(true);
    expect(JSON.stringify(invalid.content)).toContain('reason');
    expect(
      await data(
        await reporter.session.fetch(`/taskReports/${started.runId}`),
        200,
      ),
    ).toMatchObject({ status: 'unreported' });
    expect((await request('/reportedTasks', { headers: auth })).status).toBe(
      403,
    );
    expect(
      await data(await reporter.session.fetch('/reportedTasks'), 200),
    ).toEqual([expect.objectContaining({ taskId: started.taskId })]);
    expect(
      await data(await other.session.fetch('/reportedTasks'), 200),
    ).toEqual([]);
    expect(
      (await other.session.fetch(`/taskReports/${started.runId}`)).status,
    ).toBe(404);
    expect(
      (
        await other.session.fetch(
          `/taskReports/${started.runId}/finish`,
          json({ status: 'ended', result: 'other account' }),
        )
      ).status,
    ).toBe(404);
    const finished = await call('finish_task_report', {
      operationKey: newOperation(),
      runId: started.runId,
      report: { status: 'ended', result: '完成', taskOutcome: 'succeeded' },
    });
    expect(finished).toMatchObject({
      runId: started.runId,
      status: 'ended',
      taskOutcome: 'succeeded',
    });
    expect(
      await data(
        await reporter.session.fetch(`/reportedTasks/${started.taskId}`),
        200,
      ),
    ).toMatchObject({ outcome: 'succeeded' });
    const guide = await data(
      await reporter.session.fetch('/taskReporting/connection'),
      200,
    );
    expect(guide).toEqual({
      path: '/mcp/task-reporting',
      rules: client.getInstructions(),
    });
    await keys.revoke(reporter.user.id, issued.key.id);
    await expect(client.listTools()).rejects.toThrow();
  } finally {
    await client.close();
    const closed = once(loopback, 'close');
    loopback.close();
    await closed;
  }
});
