/// <reference lib="dom" />
import { randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const entry = process.env.APP_URL;
const adminName = process.env.STARTER_TEST_ADMIN_USERNAME;
const adminPassword = process.env.STARTER_TEST_ADMIN_PASSWORD;
const app = entry ? new URL(`${entry.replace(/\/+$/, '')}/`) : undefined;

const applicationSettings = { name: 'Application settings', exact: true };
const platformSettings = 'Platform settings';
const personalSettings = { name: 'Personal settings', exact: true };
const openAccountMenu = { name: 'Open account menu', exact: true };
const platformPages = [
  { name: 'Plugins', path: 'settings/plugins' },
  { name: 'Authentication', path: 'settings/authentication' },
  { name: 'Database', path: 'settings/database-explorer' },
] as const;

test.skip(
  !adminName || !adminPassword || !app,
  'Set APP_URL and the disposable administrator credentials.',
);

function url(path: string): string {
  return new URL(path, app).href;
}

function headers(): Record<string, string> {
  return {
    Origin: new URL(url('')).origin,
    'Idempotency-Key': `${Date.now()}.${randomUUID()}`,
  };
}

async function signIn(page: Page, username: string, password: string) {
  await page.goto(url('login'));
  await page.getByLabel('Username or email').fill(username);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('button', openAccountMenu)).toBeVisible();
}

async function openApplicationSettings(page: Page) {
  await page.getByRole('link', applicationSettings).click();
  await expect(page).toHaveURL(url('settings/users'));
  await expect(
    page.getByRole('heading', { name: 'Users', exact: true }),
  ).toBeVisible();
  return page.getByRole('navigation', { name: 'Settings navigation' });
}

test('separates application, platform and personal settings by account access', async ({
  browser,
  page,
}) => {
  expect(['localhost', '127.0.0.1', '[::1]']).toContain(app?.hostname);
  const suffix = randomBytes(5).toString('hex');
  const role = `settings-reader-${suffix}`;
  const password = randomBytes(18).toString('base64url');
  const delegateEmail = `settings-delegate-${suffix}@example.test`;
  const memberEmail = `settings-member-${suffix}@example.test`;
  const memberName = 'Settings member';

  await signIn(page, adminName!, adminPassword!);
  await test.step('Root opens Users, then the platform management pages', async () => {
    const menu = await openApplicationSettings(page);
    const platform = menu.locator(`[aria-label="${platformSettings}"]`);
    await expect(
      platform.getByText(platformSettings, { exact: true }),
    ).toBeVisible();
    await expect(
      menu.getByRole('link', { name: 'Users', exact: true }),
    ).toBeVisible();
    await expect(
      platform.getByRole('link', { name: 'Users', exact: true }),
    ).toHaveCount(0);

    for (const { name, path } of platformPages) {
      await platform.getByRole('link', { name, exact: true }).click();
      await expect(page).toHaveURL(url(path));
      await expect(
        page.getByRole('heading', { name, exact: true }),
      ).toBeVisible();
    }
    await expect(
      page.getByRole('list', { name: 'Tables in main', exact: true }),
    ).toBeVisible();
  });

  await test.step('Root opens and closes Personal settings on desktop', async () => {
    const originalUrl = page.url();
    await page.getByRole('button', openAccountMenu).click();
    await page.getByRole('menuitem', personalSettings).click();
    const dialog = page.getByRole('dialog', personalSettings);
    await expect(dialog.getByLabel('Display name')).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box?.x).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(originalUrl);
  });

  await test.step('Provision two accounts in the disposable instance', async () => {
    const createdRole = await page.request.post(
      url('api/authorization/permissionSets'),
      {
        headers: headers(),
        data: {
          key: role,
          title: 'Delegated settings reader',
          grants: [
            {
              resource: { type: 'user', id: '*' },
              actions: [{ action: 'read' }],
            },
            // Formerly delegable grants must not reveal the Root-only pages.
            ...['foundation.plugins', 'authentication.settings'].map((id) => ({
              resource: { type: 'settings', id },
              actions: [{ action: 'read' }],
            })),
            {
              resource: { type: 'page', id: 'database-explorer' },
              actions: [{ action: 'access' }],
            },
          ],
        },
      },
    );
    expect(createdRole.status(), 'create the delegated permission set').toBe(
      201,
    );
    for (const { email, name, roleKey } of [
      { email: delegateEmail, name: 'Settings delegate', roleKey: role },
      { email: memberEmail, name: memberName, roleKey: 'member' },
    ]) {
      const response = await page.request.post(url('api/users'), {
        headers: headers(),
        data: { email, name, password, roleScopes: { app: [roleKey] } },
      });
      expect(response.status(), `create ${name}`).toBe(201);
    }
  });

  await test.step('Delegated app admin opens Users but not platform pages', async () => {
    const context = await browser.newContext();
    try {
      const delegate = await context.newPage();
      await signIn(delegate, delegateEmail, password);
      const menu = await openApplicationSettings(delegate);
      await expect(
        menu.getByRole('link', { name: 'Users', exact: true }),
      ).toBeVisible();
      await expect(
        menu.getByText(platformSettings, { exact: true }),
      ).toHaveCount(0);
      for (const { name } of platformPages) {
        await expect(menu.getByRole('link', { name, exact: true })).toHaveCount(
          0,
        );
      }

      for (const { path } of platformPages) {
        await delegate.goto(url(path));
        await expect(
          delegate.getByRole('heading', { name: 'Access denied', exact: true }),
        ).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });

  await test.step('Member opens the mobile personal settings dialog', async () => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 740 },
      isMobile: true,
      hasTouch: true,
    });
    try {
      const member = await context.newPage();
      await signIn(member, memberEmail, password);
      const homeHeading = member
        .getByRole('main')
        .getByRole('heading', { level: 1, name: 'Signal Deck' });
      await expect(homeHeading).toBeVisible();
      const originalUrl = member.url();
      await expect(member.getByRole('link', applicationSettings)).toHaveCount(
        0,
      );

      await member.getByRole('button', { name: 'Open navigation' }).click();
      const navigation = member.getByRole('navigation', {
        name: 'Application navigation',
      });
      await expect(
        navigation.getByRole('link', { name: 'Home', exact: true }),
      ).toBeVisible();
      await expect(navigation.getByRole('link', personalSettings)).toHaveCount(
        0,
      );
      await member.getByRole('button', { name: 'Close navigation' }).click();

      await member.getByRole('button', openAccountMenu).click();
      await member.getByRole('menuitem', personalSettings).click();
      const dialog = member.getByRole('dialog', personalSettings);
      await expect(dialog).toBeVisible();
      await expect(dialog.getByLabel('Display name')).toHaveValue(memberName);
      expect(new URL(member.url()).pathname).toBe(
        new URL(originalUrl).pathname,
      );
      await expect
        .poll(() =>
          dialog.evaluate((element) => {
            const { left, right } = element.getBoundingClientRect();
            return Math.max(
              Math.abs(left),
              Math.abs(window.innerWidth - right),
            );
          }),
        )
        .toBeLessThanOrEqual(1);

      await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      await expect(dialog).toBeHidden();
      await expect(member).toHaveURL(originalUrl);
      await expect(homeHeading).toBeVisible();
    } finally {
      await context.close();
    }
  });
});
