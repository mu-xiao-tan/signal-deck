import { resolveAppClientContributions } from '@nocobase/app-client/plugins';
import authentication from '@nocobase/app-plugin-authentication/client/plugin';
import { describe, expect, it } from 'vitest';

import { placePlatformSettings } from '../../client/pages/settings/platform-routes.js';
import { createApplicationRoutes } from '../../client/routes.js';
import {
  buildPersonalSettingsNavigation,
  buildSettingsCatalog,
  firstNavigationPage,
  routeKey,
} from '../../client/routing/route-navigation.js';

// The application declares no authentication page of its own: both come from the plugin it registers.
function resolve() {
  const plugin = placePlatformSettings(authentication());
  return resolveAppClientContributions([
    {
      packageName: '@nocobase/app-template-default',
      source: 'application',
      routes: createApplicationRoutes(),
    },
    {
      packageName: plugin.packageName,
      source: 'plugin',
      routes: plugin.routes,
    },
  ]).routes;
}

describe('the authentication plugin’s settings pages in the application', () => {
  it('lists global Authentication in Platform settings, and hides it when denied', () => {
    const routes = resolve();
    const platform = (denied: Set<string>) =>
      buildSettingsCatalog(routes, denied)
        .find(({ route }) => route.name === 'systemSettings.platform')
        ?.modules.map(({ target }) => target.path) ?? [];
    expect(platform(new Set())).toContain('/settings/authentication');
    const page = buildSettingsCatalog(routes, new Set())
      .flatMap(({ modules }) => modules)
      .find(({ target }) => target.path === '/settings/authentication')!;
    expect(page.target.authz).toBe('unrestricted');
    expect(platform(new Set([routeKey(page.target)]))).not.toContain(
      '/settings/authentication',
    );
  });

  it('opens Profile first and keeps Account and security in the personal menu', () => {
    const menu = buildPersonalSettingsNavigation(resolve(), new Set());
    expect(menu.map(({ route }) => route.name)).toEqual([
      'personalSettings.account',
    ]);
    expect(firstNavigationPage(menu)?.path).toBe('/me/profile');
    expect(menu[0]?.children.map(({ route }) => route.path)).toContain(
      '/me/security',
    );
  });
});
