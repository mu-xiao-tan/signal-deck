import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineClientPlugins } from '@nocobase/app-client/plugins';
import { defineAppRuntime } from '@nocobase/app-client/runtime';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import plugins from './plugins.js';
import { placePlatformSettings } from './pages/settings/platform-routes.js';
import reactProviders from './react-providers.js';
import { createApplicationRoutes } from './routes.js';
import serviceProviders from './service-provider.js';

// 保持 client/plugins.ts 的注册数组可由官方 CLI 管理，再调整实际启用插件的设置路由。
const settingsPlugins = defineClientPlugins(
  plugins.plugins.map(placePlatformSettings),
);

const appRuntime = defineAppRuntime({
  packageName: 'signal-deck',
  createAppConfig: createAppClientConfig,
  defaultConfigs,
  serviceProviders,
  locales,
  reactProviders,
  routes: () => createApplicationRoutes(settingsPlugins),
  plugins: settingsPlugins,
  // 保留框架运行依赖；业务开始使用相应能力时再开放这些页面。
  excludedRouteIds: [
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:models',
    '@nocobase/app-plugin-agents:runtimes',
    '@nocobase/app-plugin-agents:skills',
    '@nocobase/app-plugin-agents:usage',
    '@nocobase/app-plugin-agents:agentPreferences',
    '@nocobase/app-plugin-file:fileStorage',
    '@nocobase/app-plugin-mail:mailAccounts',
    '@nocobase/app-plugin-mail:mailSettings',
    '@nocobase/app-plugin-scheduler:schedules',
  ],
  headerActions,
  headerActionOverrides,
});

export default appRuntime;
