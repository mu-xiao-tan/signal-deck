import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, test } from '@playwright/test';

const entry = process.env.APP_URL;
const adminName = process.env.STARTER_TEST_ADMIN_USERNAME;
const adminPassword = process.env.STARTER_TEST_ADMIN_PASSWORD;
test.skip(
  !entry || !adminName || !adminPassword,
  'Set APP_URL and disposable administrator credentials.',
);

test('a scoped remote agent reports a task and a member reads the actual history on desktop and phone', async ({
  browser,
}) => {
  const base = new URL(`${entry!.replace(/\/+$/, '')}/`);
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(base.hostname);
  const url = (path: string) => new URL(path, base).href;
  const headers = () => ({
    Origin: base.origin,
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  });
  const admin = await browser.newContext({ locale: 'en-US' });
  const account = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1280, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const username = `reporter${randomUUID().slice(0, 8)}`;
  const password = `reporter-${randomUUID()}`;
  const mcp = new Client({
    name: 'signal-deck-browser-acceptance',
    version: '1.0.0',
  });
  try {
    const authorized = await admin.request.post(
      url('api/auth/sign-in/username'),
      {
        headers: headers(),
        data: { username: adminName, password: adminPassword },
      },
    );
    expect(authorized.status()).toBe(200);
    const create = await admin.request.post(url('api/users'), {
      headers: headers(),
      data: {
        username,
        name: username,
        email: `${username}@example.test`,
        password,
        roleScopes: { app: ['signal-deck-task-reporter'] },
      },
    });
    expect(create.status()).toBe(201);
    const signedIn = await account.request.post(
      url('api/auth/sign-in/username'),
      { headers: headers(), data: { username, password } },
    );
    expect(signedIn.status()).toBe(200);
    const allKeys = await account.request.get(url('api/apiKeys/grantable'));
    expect(allKeys.status()).toBe(200);
    const templates = (await allKeys.json()).data.templates;
    const template = templates.find(
      (item: { id: string }) => item.id === 'signalDeck.taskReporter',
    );
    expect(template?.permissions).toBeDefined();
    const issue = await account.request.post(url('api/apiKeys'), {
      headers: headers(),
      data: {
        name: 'Disposable browser test',
        expiresInDays: 7,
        permissions: template.permissions,
      },
    });
    expect(issue.status()).toBe(201);
    const { secret } = (await issue.json()).data;
    const mcpUrl = url('mcp/task-reporting');
    await mcp.connect(
      new StreamableHTTPClientTransport(new URL(mcpUrl), {
        requestInit: { headers: { 'x-api-key': secret } },
      }),
    );

    const page = await account.newPage();
    await page.goto(url('tasks'));
    await expect(
      page.getByRole('heading', { name: 'Task activity' }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText('No tasks have been reported.', { exact: false }),
    ).toBeVisible();
    await page.getByText('Connect an agent', { exact: true }).click();
    await expect(page.getByText(mcpUrl, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Copy · MCP server URL' }).click();
    await expect(page.getByText('Copied.', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      mcpUrl,
    );
    await expect(
      page.getByText('每轮对话开始', { exact: false }),
    ).toBeVisible();

    async function call(name: string, args: Record<string, unknown>) {
      const reply = await mcp.callTool({
        name,
        arguments: { operationKey: `${Date.now()}.${randomUUID()}`, ...args },
      });
      if (reply.isError) throw new Error(JSON.stringify(reply.content));
      const payload = reply.structuredContent as
        | { data: { taskId: string; runId: string; durationMs?: number } }
        | undefined;
      if (!payload?.data) throw new Error('MCP returned no task report.');
      return payload.data;
    }
    const source = { source: 'MCP browser smoke', sessionId: 'acceptance' };
    const main = await call('start_task_report', {
      report: {
        ...source,
        kind: 'main',
        title: 'Site status acceptance',
        summary: 'Verify the site',
      },
    });
    const child = await call('start_task_report', {
      report: {
        ...source,
        kind: 'child',
        parentTaskId: main.taskId,
        title: 'Check the API',
        summary: 'Check database connection',
      },
    });
    const ended = await call('finish_task_report', {
      runId: main.runId,
      report: {
        status: 'exception',
        result: 'Investigation paused',
        reason: 'Network inspection timed out',
      },
    });
    expect(ended.durationMs).toBeGreaterThanOrEqual(0);
    await page.reload();
    await page.getByRole('link', { name: 'Site status acceptance' }).click();
    const details = page.getByRole('main');
    const title = details.getByRole('heading', {
      name: 'Site status acceptance',
    });
    await expect(title).toBeVisible();
    await expect(
      details.getByText('Not closed', { exact: true }).first(),
    ).toBeVisible();
    await expect(
      page.getByText('Exception reason', { exact: true }),
    ).toBeVisible();
    await expect(page.getByText('Network inspection timed out')).toBeVisible();
    await expect(page.getByText('Investigation paused')).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Check the API' }),
    ).toBeVisible();

    for (const width of [375, 400]) {
      await page.setViewportSize({ width, height: 667 });
      await expect(
        page.getByText('Network inspection timed out'),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
    }
    await page.getByRole('link', { name: 'Check the API' }).click();
    await expect(page).toHaveURL(url(`tasks/${child.taskId}`));
    await expect(
      page.getByText('End not reported', { exact: true }),
    ).toBeVisible();
    await page.goBack();
    await expect(
      page.getByRole('heading', { name: 'Site status acceptance' }),
    ).toBeVisible();
  } finally {
    await mcp.close();
    await account.close();
    await admin.close();
  }
});
