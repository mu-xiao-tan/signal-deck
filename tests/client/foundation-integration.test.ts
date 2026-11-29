import {
  defineClientPlugins,
  type AppClientRegisteredRoute,
} from '@nocobase/app-client/plugins';
import { resolveAppRuntime } from '@nocobase/app-client/runtime';
import { describe, expect, it } from 'vitest';

import appRuntime from '../../client/runtime.js';
import { permissionPageCatalog } from '../../client/pages/settings/permission-catalog.js';
import { createApplicationRoutes } from '../../client/routes.js';
import cliPlugins from '../../cli/plugins.js';
import {
  buildRouteNavigation,
  buildSettingsCatalog,
  routeKey,
} from '../../client/routing/route-navigation.js';

function flatten(
  routes: readonly AppClientRegisteredRoute[],
): AppClientRegisteredRoute[] {
  return routes.flatMap((route) => [route, ...flatten(route.children ?? [])]);
}

describe('plugins page integration', () => {
  it('keeps the Plugins URL but requires ROOT in Platform settings', async () => {
    const runtime = await resolveAppRuntime(appRuntime);
    const platform = buildSettingsCatalog(runtime.routes, new Set()).find(
      ({ route }) => route.name === 'systemSettings.platform',
    );
    const plugins = platform?.modules.find(
      ({ route }) => route.name === 'plugins',
    );
    expect(plugins?.target.path).toBe('/settings/plugins');
    expect(plugins?.route).toMatchObject({
      id: '@nocobase/app-plugin-foundation:plugins',
      auth: 'required',
      authz: 'unrestricted',
    });
    const denied = new Set(
      platform?.modules.map(({ target }) => routeKey(target)),
    );
    expect(
      buildSettingsCatalog(runtime.routes, denied).map(
        ({ route }) => route.category,
      ),
    ).not.toContain('platform');
    // A settings page, not a business menu entry.
    expect(
      buildRouteNavigation(runtime.routes, new Set()).some(
        ({ route }) => route.name === 'plugins',
      ),
    ).toBe(false);
  });

  it('does not offer Plugins as a role-editor setting or a business menu', async () => {
    const { routes } = await resolveAppRuntime(appRuntime);
    const catalog = permissionPageCatalog(routes);
    const owners = catalog.settings.flatMap((category) =>
      category.modules
        .filter(({ route }) => route.name === 'plugins')
        .map(() => category.route.name),
    );
    expect(owners).toEqual([]);
    const menu = (items: typeof catalog.navigation): readonly string[] =>
      items.flatMap((item) => [item.route.name, ...menu(item.children)]);
    expect(menu(catalog.navigation)).not.toContain('plugins');
  });

  it('sends the earlier Foundation and capability guide addresses to the plugins page', async () => {
    const runtime = await resolveAppRuntime(appRuntime);
    const paths = flatten(runtime.routes)
      .filter(
        (route) =>
          route.packageName === '@nocobase/app-plugin-foundation' &&
          route.name !== 'plugins',
      )
      .map((route) => [route.path, route.navigation, route.authz]);
    expect(paths).toEqual([
      ['/settings/foundation', undefined, 'unrestricted'],
      ['/settings/capabilities', undefined, 'unrestricted'],
      ['/settings/capabilities/:entryId', undefined, 'unrestricted'],
    ]);
  });

  it('only contributes platform and personal entries for registered plugins', async () => {
    const disabledPackages = [
      '@nocobase/app-plugin-agents',
      '@nocobase/app-plugin-database-explorer',
      '@nocobase/app-plugin-foundation',
    ];
    const plugins = defineClientPlugins(
      appRuntime.plugins.plugins.filter(
        ({ packageName }) => !disabledPackages.includes(packageName),
      ),
    );
    const { routes } = await resolveAppRuntime({
      ...appRuntime,
      plugins,
      routes: createApplicationRoutes(plugins),
    });
    const paths = flatten(routes).map(({ path }) => path);
    expect(paths).not.toContain('/settings/models');
    expect(paths).not.toContain('/settings/database-explorer');
    expect(paths).not.toContain('/me/agent');
    expect(paths).not.toContain('/settings/plugins');
    expect(paths).not.toContain('/settings/foundation');
    expect(paths).toContain('/me/profile');
  });

  it('adds no build step: the plugin contributes no commands', () => {
    expect(
      cliPlugins.plugins.map((plugin) => plugin.packageName),
    ).not.toContain('@nocobase/app-plugin-foundation');
  });
});
